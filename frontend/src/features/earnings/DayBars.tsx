import { useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormat } from '@/features/booking/format'
import { axisTop, type Day, type Measure } from './days'

const WEEK = 7

export function DayBars({
  days,
  measure,
  label,
}: {
  days: Day[]
  measure: Measure
  label: string
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const [active, setActive] = useState<number | null>(null)
  const values = days.map((day) => day[measure])
  const top = axisTop(Math.max(...values))
  const bottom = Math.min(0, ...values)
  const span = top - bottom
  const zero = (-bottom / span) * 100
  const shown = active === null ? undefined : days[active]
  const position = active === null ? 0 : ((active + 0.5) / days.length) * 100

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    setActive((current) =>
      Math.min(days.length - 1, Math.max(0, (current ?? days.length - 1 - step) + step)),
    )
  }

  return (
    <div className="relative mt-2 flex flex-col gap-2">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
        <div aria-hidden className="tabular relative w-10 text-right text-xs text-ink-muted">
          <span className="absolute top-8 right-0 -translate-y-1/2">{format.amount(top)}</span>
          <span className="absolute right-0 translate-y-1/2" style={{ bottom: `${zero}%` }}>
            0
          </span>
        </div>
        <div
          role="group"
          aria-label={label}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          className="relative h-48 rounded-lg pt-8 focus-visible:outline-lime"
        >
          <div className="relative flex h-full">
            <span className="absolute inset-x-0 top-0 border-t border-ink-2" />
            <span
              className="absolute inset-x-0 border-t border-ink-3"
              style={{ bottom: `${zero}%` }}
            />
            {values.map((value, index) => (
              <span
                key={days[index]!.date}
                data-day={days[index]!.date}
                onPointerEnter={() => setActive(index)}
                className="relative h-full min-w-0 flex-1"
              >
                <span
                  className={`absolute left-1/2 w-3/5 max-w-6 -translate-x-1/2 bg-lime transition-opacity duration-(--duration-exit) ${
                    value < 0 ? 'rounded-b' : 'rounded-t'
                  } ${active !== null && active !== index ? 'opacity-40' : ''}`}
                  style={{
                    height: `${(Math.abs(value) / span) * 100}%`,
                    bottom: `${((Math.min(value, 0) - bottom) / span) * 100}%`,
                  }}
                />
              </span>
            ))}
          </div>
          {shown ? (
            <p
              role="status"
              className="pointer-events-none absolute -top-6 z-10 flex flex-col rounded-xl bg-surface px-3 py-1.5 text-sm leading-snug whitespace-nowrap text-ink"
              style={{ left: `${position}%`, translate: `-${position}% 0` }}
            >
              <span className="text-xs text-ink-3">{format.day(shown.date)}</span>
              <span>
                <span className="font-bold">{format.money(shown[measure], 'EUR')}</span>
                {' · '}
                {t('earnings.bookings', { count: shown.paidBookings })}
              </span>
            </p>
          ) : null}
        </div>
        <span />
        <div aria-hidden className="flex text-xs text-ink-muted">
          {days.map((day, index) => (
            <span key={day.date} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
              {days.length <= WEEK
                ? format.weekday(day.date)
                : (days.length - 1 - index) % WEEK === 0 && index > 0
                  ? format.day(day.date)
                  : null}
            </span>
          ))}
        </div>
      </div>
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">{format.day(day.date)}</th>
                <td>{format.money(day[measure], 'EUR')}</td>
                <td>{t('earnings.bookings', { count: day.paidBookings })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
