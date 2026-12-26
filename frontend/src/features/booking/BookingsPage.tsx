import { ChevronRight, Ticket } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Loading, PageHeader } from '@/components/ui'
import { EmptyState, ErrorMessage, StatusDot } from '@/components/Feedback'
import { useMyBookings, type BookingSummary } from '@/features/booking/bookingsApi'
import { usePaidBookings } from '@/features/booking/api'
import { InvoiceButton } from '@/features/booking/InvoicesPage'
import { openStatuses, statusTones, useFormat } from '@/features/booking/format'

type Summary = BookingSummary

function BookingRow({ booking, paid }: { booking: Summary; paid: boolean }) {
  const { t } = useTranslation('bookings')
  const format = useFormat()
  return (
    <li>
      <Link
        to={`/bookings/${booking.id}`}
        className="group flex min-h-11 flex-col gap-1 rounded-card bg-surface px-5 py-4 no-underline shadow-sh-1 transition-shadow duration-150 hover:shadow-sh-2 sm:px-6"
      >
        <span className="flex items-center justify-between gap-4">
          <span className="font-semibold">{booking.locationName}</span>
          <span className="flex items-center gap-2">
            <span className="tabular text-right font-semibold">
              {format.money(booking.totalAmount, booking.currency)}
            </span>
            <ChevronRight
              aria-hidden
              className="size-4 text-ink-3 transition-transform duration-150 ease-(--ease-out) group-hover:translate-x-0.5 group-hover:text-ink"
            />
          </span>
        </span>
        <span className="text-ink-2">
          {format.period(booking.startsAt, booking.endsAt)} ·{' '}
          <span className="tabular font-semibold whitespace-nowrap">{booking.vehiclePlate}</span>
        </span>
        <StatusDot tone={statusTones[booking.status]}>{t(`status.${booking.status}`)}</StatusDot>
      </Link>
      {paid && booking.id ? (
        <div className="flex flex-wrap items-center justify-end gap-3 px-5 py-2 sm:px-6">
          <Link
            to={`/bookings/${booking.id}/receipt`}
            className="inline-flex min-h-11 items-center"
          >
            {t('list.receipt')}
          </Link>
          <InvoiceButton bookingId={booking.id} />
        </div>
      ) : null}
    </li>
  )
}

export function BookingsPage() {
  const { t } = useTranslation('bookings')
  const bookings = useMyBookings()
  const paid = new Set((usePaidBookings().data ?? []).map((p) => p.bookingId))

  if (bookings.isPending) return <Loading />
  if (bookings.isError)
    return <ErrorMessage error={bookings.error} onRetry={() => void bookings.refetch()} />

  const upcoming = bookings.data.filter((b) => openStatuses.includes(b.status)).reverse()
  const past = bookings.data.filter((b) => !openStatuses.includes(b.status))

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t('list.title')} />
      {bookings.data.length === 0 ? (
        <EmptyState icon={Ticket}>
          <span className="flex flex-col items-start gap-1">
            {t('list.empty')}
            <span className="text-ink-3">{t('list.emptyHint')}</span>
            <Link to="/map" className="font-semibold text-ink underline underline-offset-3">
              {t('list.findParking')}
            </Link>
          </span>
        </EmptyState>
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
              {t('list.upcoming')}
            </h2>
            {upcoming.length === 0 ? (
              <EmptyState>{t('list.empty')}</EmptyState>
            ) : (
              <ul className="flex flex-col gap-3">
                {upcoming.map((b) => (
                  <BookingRow key={b.id} booking={b} paid={paid.has(b.id)} />
                ))}
              </ul>
            )}
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
              {t('list.past')}
            </h2>
            {past.length === 0 ? (
              <EmptyState>{t('list.emptyPast')}</EmptyState>
            ) : (
              <ul className="flex flex-col gap-3">
                {past.map((b) => (
                  <BookingRow key={b.id} booking={b} paid={paid.has(b.id)} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
