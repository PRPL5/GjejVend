import { Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useHours } from './lotsApi'

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7]

/** The weekly hours on the public parking page (M1). Today is in bold; a missing day is closed. */
export function OpeningHours({
  locationId,
  today = new Date(),
}: {
  locationId: string
  today?: Date
}) {
  const { t } = useTranslation('listings')
  const hours = useHours(locationId)
  if (!hours.isSuccess) return null

  const days = t('hours.days', { returnObjects: true }) as string[]
  const isoToday = ((today.getDay() + 6) % 7) + 1

  return (
    <section className="flex flex-col gap-3 rounded-card bg-surface p-6 shadow-sh-1">
      <h2 className="flex items-center gap-2 font-display text-xl font-extrabold tracking-[-0.02em]">
        <Clock aria-hidden className="size-5" />
        {t('public.hours')}
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
        {WEEKDAYS.map((weekday) => {
          const day = hours.data.find((item) => item.weekday === weekday)
          const time = !day
            ? t('public.closed')
            : day.opensAt === '00:00' && day.closesAt === '00:00'
              ? t('public.allDay')
              : `${day.opensAt} – ${day.closesAt}`
          const bold = weekday === isoToday ? 'font-bold text-ink' : 'text-ink-2'
          return (
            <div key={weekday} className="contents">
              <dt className={bold}>{days[weekday - 1]}</dt>
              <dd className={`tabular ${bold}`}>{time}</dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}
