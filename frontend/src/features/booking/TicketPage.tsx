import { Navigation } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button, buttonClass, Loading, Notice } from '@/components/ui'
import { ErrorMessage, StatusDot } from '@/components/Feedback'
import { TextAreaField, TextField } from '@/components/Field'
import { Sheet } from '@/components/Sheet'
import {
  useCancelBooking,
  useExtendBooking,
  useTicket,
  type Ticket,
} from '@/features/booking/bookingsApi'
import {
  formatDuration,
  fromLocalInput,
  mapsLink,
  statusTones,
  toLocalInput,
  useFormat,
} from '@/features/booking/format'
import { useRefundPreview } from '@/features/booking/api'
import { ReviewForm } from '@/features/booking/ReviewForm'
import { useNow } from '@/features/booking/useNow'

function countdown(ticket: Ticket, now: number): { key: string; target: number } | null {
  const starts = Date.parse(ticket.startsAt)
  const ends = Date.parse(ticket.endsAt)
  if (ticket.status === 'Pending' && ticket.expiresAt)
    return { key: 'ticket.expiresIn', target: Date.parse(ticket.expiresAt) }
  if (ticket.status === 'Confirmed' && now < starts)
    return { key: 'ticket.startsIn', target: starts }
  if ((ticket.status === 'Confirmed' || ticket.status === 'Active') && now < ends)
    return { key: 'ticket.endsIn', target: ends }
  return null
}

export function TicketPage() {
  const { t } = useTranslation('bookings')
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  const payment = search.get('payment')
  const ticket = useTicket(id)
  const now = useNow(15_000)
  const format = useFormat()
  const [sheet, setSheet] = useState<'extend' | 'cancel' | null>(null)
  const [reviewed, setReviewed] = useState(false)

  if (!ticket.data) {
    return ticket.isError ? (
      <ErrorMessage error={ticket.error} onRetry={() => void ticket.refetch()} />
    ) : (
      <Loading />
    )
  }

  const data = ticket.data
  const timer = countdown(data, now)
  const canExtend = data.status === 'Confirmed' || data.status === 'Active'
  const canCancel = data.status === 'Pending' || data.status === 'Confirmed'

  return (
    <article className="flex flex-col gap-6">
      {ticket.isError && <Notice tone="warning">{t('ticket.offline')}</Notice>}
      {payment === 'success' && <Notice tone="success">{t('ticket.extensionPaid')}</Notice>}
      {payment === 'cancelled' && <Notice tone="warning">{t('ticket.extensionCancelled')}</Notice>}

      <header className="flex flex-col gap-3">
        <StatusDot tone={statusTones[data.status]}>{t(`status.${data.status}`)}</StatusDot>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-4xl font-extrabold tracking-[-0.035em] sm:text-5xl">
            {data.locationName}
          </h1>
          <p className="text-ink-2">{data.addressLine}</p>
        </div>
        {timer && (
          <p
            className="tabular self-start rounded-2xl bg-ink px-5 py-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-surface"
            aria-live="polite"
          >
            {t(timer.key, { time: formatDuration(timer.target - now) })}
          </p>
        )}
        {data.status === 'Pending' && (
          <p className="flex flex-wrap items-center gap-2 text-ink-2">
            {t('ticket.pendingNote')} <Link to={`/bookings/${data.id}/pay`}>{t('ticket.pay')}</Link>
          </p>
        )}
        {(data.status === 'Expired' || data.status === 'NoShow' || data.status === 'Cancelled') && (
          <div className="flex flex-col items-start gap-3 rounded-2xl bg-paper-2 p-4">
            <p className="text-ink-2">{t(`ticket.ended.${data.status}`)}</p>
            <Link to={`/parking/${data.locationId}`} className={buttonClass('secondary')}>
              {t('ticket.bookAgain')}
            </Link>
          </div>
        )}
        {data.cancellationReason && (
          <p className="text-ink-2">
            {t('ticket.cancellationReason', { reason: data.cancellationReason })}
          </p>
        )}
      </header>

      {data.ticketToken && (
        <section className="flex flex-col items-start gap-4 rounded-card bg-ink p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
          <div className="rounded-2xl bg-surface p-4">
            <QRCodeSVG
              value={data.ticketToken}
              size={208}
              fgColor="#10201a"
              title={t('ticket.qrHint')}
            />
          </div>
          <p className="max-w-[32ch] text-ink-muted">{t('ticket.qrHint')}</p>
        </section>
      )}

      <dl className="grid grid-cols-[auto_1fr] border-t border-line">
        {[
          [t('ticket.reference'), <span className="tabular font-semibold">{data.reference}</span>],
          [t('ticket.period'), format.period(data.startsAt, data.endsAt)],
          [t('ticket.plate'), <span className="tabular font-semibold">{data.vehiclePlate}</span>],
          ...(data.spaceLabel
            ? [
                [
                  t('ticket.space'),
                  <span className="tabular font-semibold">{data.spaceLabel}</span>,
                ],
              ]
            : []),
          [
            t('ticket.total'),
            <span className="tabular font-semibold">
              {format.money(data.totalAmount, data.currency)}
            </span>,
          ],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="col-span-2 grid grid-cols-subgrid gap-x-6 border-b border-line py-3"
          >
            <dt className="text-ink-2">{label}</dt>
            <dd className="text-right sm:text-left">{value}</dd>
          </div>
        ))}
      </dl>

      {data.arrivalInstructions && (
        <section className="flex flex-col gap-1">
          <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
            {t('ticket.arrivalInstructions')}
          </h2>
          <p className="whitespace-pre-line">{data.arrivalInstructions}</p>
        </section>
      )}
      {data.accessInstructions && (
        <section className="flex flex-col gap-1">
          <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
            {t('ticket.accessInstructions')}
          </h2>
          <p className="whitespace-pre-line">{data.accessInstructions}</p>
        </section>
      )}

      {data.status === 'Completed' && !data.hasReview && !reviewed && (
        <ReviewForm bookingId={data.id} onDone={() => setReviewed(true)} />
      )}
      {reviewed && <p role="status">{t('review.thanks')}</p>}

      <div className="flex flex-wrap gap-2">
        <a
          href={mapsLink(data.latitude, data.longitude)}
          target="_blank"
          rel="noreferrer"
          className={buttonClass('primary')}
        >
          <Navigation aria-hidden className="size-4" />
          {t('ticket.navigate')}
        </a>
        {canExtend && (
          <Button variant="secondary" type="button" onClick={() => setSheet('extend')}>
            {t('ticket.extend')}
          </Button>
        )}
        {canCancel && (
          <Button variant="secondary" type="button" onClick={() => setSheet('cancel')}>
            {t('ticket.cancel')}
          </Button>
        )}
      </div>

      <Sheet open={sheet === 'extend'} title={t('extend.title')} onClose={() => setSheet(null)}>
        <ExtendForm ticket={data} onDone={() => setSheet(null)} />
      </Sheet>
      <Sheet open={sheet === 'cancel'} title={t('cancel.title')} onClose={() => setSheet(null)}>
        <CancelForm ticket={data} onDone={() => setSheet(null)} />
      </Sheet>
    </article>
  )
}

function ExtendForm({ ticket, onDone }: { ticket: Ticket; onDone: () => void }) {
  const { t } = useTranslation('bookings')
  const extend = useExtendBooking(ticket.id)
  const [endsAt, setEndsAt] = useState(() =>
    toLocalInput(new Date(Date.parse(ticket.endsAt) + 3_600_000)),
  )

  function submit(event: FormEvent) {
    event.preventDefault()
    extend.mutate(fromLocalInput(endsAt), {
      onSuccess: (result) =>
        result.checkoutUrl ? window.location.assign(result.checkoutUrl) : onDone(),
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        label={t('extend.newEnd')}
        type="datetime-local"
        value={endsAt}
        min={toLocalInput(new Date(ticket.endsAt))}
        onChange={(e) => setEndsAt(e.target.value)}
        required
      />
      <p className="text-sm text-ink-2">{t('extend.payNote')}</p>
      {extend.isError && <ErrorMessage error={extend.error} />}
      <Button type="submit" variant="primary" loading={extend.isPending || extend.isSuccess}>
        {t('extend.submit')}
      </Button>
    </form>
  )
}

function CancelForm({ ticket, onDone }: { ticket: Ticket; onDone: () => void }) {
  const { t } = useTranslation('bookings')
  const format = useFormat()
  const refund = useRefundPreview(ticket.id)
  const cancel = useCancelBooking(ticket.id)
  const [reason, setReason] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    cancel.mutate(reason, { onSuccess: onDone })
  }

  const money = (amount: number) => format.money(amount, refund.data?.currency ?? 'EUR')
  const paid = refund.data?.paidAmount ?? 0
  const back = refund.data?.refundAmount ?? 0

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {paid > 0 && (
        <Notice tone={back > 0 ? 'success' : 'warning'}>
          {back > 0
            ? t('cancel.refund', { refund: money(back), paid: money(paid) })
            : t('cancel.noRefund')}
        </Notice>
      )}
      <TextAreaField
        label={t('cancel.reason')}
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
      />
      {cancel.isError && <ErrorMessage error={cancel.error} />}
      <div className="flex flex-col gap-2">
        <Button type="submit" variant="danger" loading={cancel.isPending}>
          {t('cancel.submit')}
        </Button>
        <Button variant="secondary" type="button" onClick={onDone}>
          {t('cancel.keep')}
        </Button>
      </div>
    </form>
  )
}
