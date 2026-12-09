import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ErrorMessage, StatusDot } from '@/components/Feedback'
import { SelectField, TextField } from '@/components/Field'
import { buttonClass } from '@/components/ui'
import { fromLocalInput, toLocalInput, useFormat } from '@/features/booking/format'
import { useQuote, useStayAvailability } from './lotsApi'

export const DURATIONS = [1, 2, 3, 4, 6, 8, 12, 24]
const HOUR = 3_600_000

/** The next quarter hour, at least 15 minutes from now: the earliest a driver can sensibly arrive. */
export function nextQuarter(now = new Date()): Date {
  const start = new Date(now.getTime() + 15 * 60_000)
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0)
  return start
}

/** The stay the page opens with: the one from the search (?from&to) or two hours from the next quarter. */
export function initialStay(
  params: URLSearchParams,
  now = new Date(),
): { start: string; hours: number } {
  const from = params.get('from')
  const to = params.get('to')
  const start = from ? new Date(from) : nextQuarter(now)
  const hours = from && to ? Math.round((new Date(to).getTime() - start.getTime()) / HOUR) : 2
  return {
    start: toLocalInput(start),
    hours: DURATIONS.includes(hours) ? hours : 2,
  }
}

/**
 * The booking card on the parking page (M1): the driver picks a time, sees the price (IPricingQuery)
 * and the free spots for that time (IAvailabilityService), and "Book" hands the same time to M2 checkout.
 */
export function BookingCard({
  locationId,
  hourlyPrice,
  params,
}: {
  locationId: string
  hourlyPrice: string
  params: URLSearchParams
}) {
  const { t } = useTranslation('listings')
  const format = useFormat()
  const [stay, setStay] = useState(() => initialStay(params))
  const valid = stay.start !== '' && !Number.isNaN(new Date(stay.start).getTime())
  const from = valid ? fromLocalInput(stay.start) : ''
  const to = valid ? new Date(new Date(stay.start).getTime() + stay.hours * HOUR).toISOString() : ''

  const quote = useQuote(locationId, from, to, valid)
  const availability = useStayAvailability(locationId, from, to, valid)
  const period = availability.data
  const bookable = valid && period?.isOpen === true && (period.freeCapacity ?? 0) > 0

  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-baseline gap-1">
        <span className="tabular font-display text-4xl font-extrabold tracking-[-0.035em]">
          {hourlyPrice}
        </span>
        <span className="text-ink-3">{t('book.perHour')}</span>
      </p>

      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
        <TextField
          label={t('book.arrive')}
          type="datetime-local"
          value={stay.start}
          onChange={(e) => setStay({ ...stay, start: e.target.value })}
          required
        />
        <SelectField
          label={t('book.duration')}
          value={stay.hours}
          onChange={(e) => setStay({ ...stay, hours: Number(e.target.value) })}
        >
          {DURATIONS.map((hours) => (
            <option key={hours} value={hours}>
              {t('book.hours', { count: hours })}
            </option>
          ))}
        </SelectField>
      </div>

      <div aria-live="polite" className="flex flex-col gap-2 rounded-2xl bg-paper-2 p-4">
        {quote.isSuccess ? (
          <p className="flex items-baseline justify-between gap-2">
            <span className="text-ink-2">{t('book.total', { count: stay.hours })}</span>
            <span className="tabular font-display text-2xl font-extrabold tracking-[-0.02em]">
              {format.money(quote.data.totalAmount ?? 0, quote.data.currency ?? 'EUR')}
            </span>
          </p>
        ) : null}
        {quote.isPending && valid ? <p className="text-ink-3">{t('book.checking')}</p> : null}
        {period ? (
          <StatusDot
            tone={
              !period.isOpen ? 'muted' : (period.freeCapacity ?? 0) === 0 ? 'danger' : 'available'
            }
          >
            {!period.isOpen
              ? t('book.closed')
              : (period.freeCapacity ?? 0) === 0
                ? t('book.full')
                : t('book.free', { count: period.freeCapacity ?? 0 })}
          </StatusDot>
        ) : null}
      </div>
      {quote.isError ? <ErrorMessage error={quote.error} /> : null}
      {availability.isError ? <ErrorMessage error={availability.error} /> : null}

      {bookable ? (
        <Link
          to={`/checkout/${locationId}?${new URLSearchParams({ from, to }).toString()}`}
          className={buttonClass('primary', 'w-full')}
        >
          {t('book.book')}
        </Link>
      ) : (
        <p className="rounded-full bg-paper-3 px-5 py-3 text-center font-bold text-ink-3">
          {t('book.unavailable')}
        </p>
      )}
    </div>
  )
}
