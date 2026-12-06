import { Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'
import { ErrorMessage } from '@/components/Feedback'
import { TextAreaField } from '@/components/Field'
import { useReviewBooking } from '@/features/booking/bookingsApi'

const starClass = (filled: boolean) => `size-5 ${filled ? 'fill-ink text-ink' : 'text-line-strong'}`

export function Stars({ rating, label }: { rating: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} aria-hidden className={starClass(value <= rating)} />
      ))}
    </span>
  )
}

export function ReviewForm({ bookingId, onDone }: { bookingId: string; onDone: () => void }) {
  const { t } = useTranslation('bookings')
  const review = useReviewBooking(bookingId)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    review.mutate({ rating, comment: comment.trim() || null }, { onSuccess: onDone })
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sh-2 sm:p-6"
    >
      <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
        {t('review.title')}
      </h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('review.rating')}</legend>
        <div className="-ml-2 flex">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={rating === value}
              aria-label={t('review.stars', { count: value })}
              onClick={() => setRating(value)}
              className="grid size-11 place-items-center rounded-full transition-transform duration-150 ease-(--ease-out) hover:bg-paper-2 active:scale-90"
            >
              <Star
                aria-hidden
                className={`size-7 ${rating >= value ? 'fill-ink text-ink' : 'text-ink-3'}`}
              />
            </button>
          ))}
        </div>
      </fieldset>
      <TextAreaField
        label={t('review.comment')}
        value={comment}
        maxLength={1000}
        onChange={(e) => setComment(e.target.value)}
      />
      {review.isError && <ErrorMessage error={review.error} />}
      <Button
        type="submit"
        variant="primary"
        className="self-start"
        disabled={rating === 0}
        loading={review.isPending}
      >
        {t('review.submit')}
      </Button>
    </form>
  )
}
