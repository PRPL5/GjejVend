import { ExternalLink, FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, ErrorNotice, Loading, PageShell } from '@/components/ui'
import { EmptyState } from '@/components/Feedback'
import { formatDate, formatMoney } from '@/lib/format'
import { useOpenInvoice, usePaidBookings } from './api'

export function InvoiceButton({ bookingId, paymentId }: { bookingId: string; paymentId?: string }) {
  const { t } = useTranslation()
  const invoice = useOpenInvoice()

  function open() {
    invoice.mutate(
      { bookingId, paymentId },
      {
        onSuccess: (result) => {
          const url = result.hostedUrl ?? result.pdfUrl
          if (url) window.open(url, '_blank', 'noopener,noreferrer')
        },
      },
    )
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <Button variant="secondary" onClick={open} loading={invoice.isPending}>
        {invoice.isPending ? t('common.loading') : t('invoices.open')}
        {!invoice.isPending && <ExternalLink aria-hidden className="size-4" />}
      </Button>
      {invoice.isError ? <ErrorNotice error={invoice.error} /> : null}
      {invoice.isSuccess && invoice.data.pdfUrl ? (
        <a
          className="text-sm font-medium"
          href={invoice.data.pdfUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('invoices.pdf')}
        </a>
      ) : null}
    </div>
  )
}

export function InvoicesPage() {
  const { t } = useTranslation()
  const bookings = usePaidBookings()

  return (
    <PageShell title={t('invoices.title')}>
      {bookings.isPending ? <Loading /> : null}
      <ErrorNotice error={bookings.error} />
      {bookings.data?.length === 0 ? (
        <EmptyState icon={FileText}>{t('invoices.empty')}</EmptyState>
      ) : null}
      {bookings.data?.length ? (
        <ul className="rounded-card bg-surface px-5 shadow-sh-1 sm:px-6">
          {bookings.data.map((booking) => (
            <li
              key={booking.paymentId}
              className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-4 last:border-0"
            >
              <div className="flex flex-col gap-1">
                <p className="tabular font-display text-xl font-extrabold">
                  {formatMoney(booking.amount, booking.currency)}
                </p>
                <p className="text-sm text-ink-2">
                  {t('invoices.booking', { id: (booking.bookingId ?? '').slice(0, 8) })} ·{' '}
                  {t('invoices.paidOn', { date: formatDate(booking.paidAt) })}
                </p>
                <p className="text-sm font-medium">
                  {t(`invoices.status.${booking.status ?? 'Succeeded'}`)}
                </p>
              </div>
              {booking.bookingId ? (
                <InvoiceButton bookingId={booking.bookingId} paymentId={booking.paymentId} />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </PageShell>
  )
}
