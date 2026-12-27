import { ChevronRight, Ticket } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Loading, MoreButton, PageHeader } from '@/components/ui'
import { EmptyState, LoadError, StatusDot } from '@/components/Feedback'
import { useMyBookings, type BookingSummary } from '@/features/booking/bookingsApi'
import { InvoiceButton } from '@/features/booking/InvoicesPage'
import { statusTones, useFormat } from '@/features/booking/format'

function BookingRow({ booking }: { booking: BookingSummary }) {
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
      {booking.isPaid ? (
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

function BookingSection({
  title,
  empty,
  bookings,
}: {
  title: string
  empty: string
  bookings: ReturnType<typeof useMyBookings>
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">{title}</h2>
      {bookings.isPending ? <Loading /> : null}
      <LoadError query={bookings} />
      {bookings.data?.items.length === 0 ? <EmptyState>{empty}</EmptyState> : null}
      {bookings.data?.items.length ? (
        <ul className="flex flex-col gap-3">
          {bookings.data.items.map((booking) => (
            <BookingRow key={booking.id} booking={booking} />
          ))}
        </ul>
      ) : null}
      <MoreButton list={bookings} />
    </section>
  )
}

export function BookingsPage() {
  const { t } = useTranslation('bookings')
  const open = useMyBookings(true)
  const past = useMyBookings(false)
  const none = open.data?.total === 0 && past.data?.total === 0

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t('list.title')} />
      {none ? (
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
          <BookingSection title={t('list.upcoming')} empty={t('list.empty')} bookings={open} />
          <BookingSection title={t('list.past')} empty={t('list.emptyPast')} bookings={past} />
        </>
      )}
    </div>
  )
}
