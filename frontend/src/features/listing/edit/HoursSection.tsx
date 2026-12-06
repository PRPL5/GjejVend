import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorMessage } from '@/components/Feedback'
import { Loading } from '@/components/ui'
import { useHours, useSaveHours, type DayHours } from '../lotsApi'
import { Section } from './Section'

type Day = { weekday: number; open: boolean; opensAt: string; closesAt: string }

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7]

/** The seven rows of the form: a saved day is open with its times, a missing day is closed. */
export function toWeek(saved: DayHours[]): Day[] {
  return WEEKDAYS.map((weekday) => {
    const day = saved.find((item) => item.weekday === weekday)
    return {
      weekday,
      open: day !== undefined,
      opensAt: day?.opensAt ?? '07:00',
      closesAt: day?.closesAt ?? '22:00',
    }
  })
}

/** Only open days are sent: the API closes every weekday that is left out. */
export function fromWeek(week: Day[]): DayHours[] {
  return week
    .filter((day) => day.open)
    .map(({ weekday, opensAt, closesAt }) => ({ weekday, opensAt, closesAt }))
}

export function HoursSection({ locationId }: { locationId: string }) {
  const { t } = useTranslation('listings')
  const hours = useHours(locationId)
  return (
    <>
      {hours.isPending ? <Loading /> : null}
      {hours.isError ? (
        <ErrorMessage error={hours.error} onRetry={() => void hours.refetch()} />
      ) : null}
      {hours.isSuccess ? (
        <WeekForm locationId={locationId} saved={hours.data} title={t('edit.sections.hours')} />
      ) : null}
    </>
  )
}

function WeekForm({
  locationId,
  saved,
  title,
}: {
  locationId: string
  saved: DayHours[]
  title: string
}) {
  const { t } = useTranslation('listings')
  const save = useSaveHours(locationId)
  const [week, setWeek] = useState(() => toWeek(saved))
  const days = t('hours.days', { returnObjects: true }) as string[]
  const change = (weekday: number, patch: Partial<Day>) => {
    save.reset()
    setWeek((current) =>
      current.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day)),
    )
  }

  return (
    <Section title={title} save={save} onSubmit={() => save.mutate(fromWeek(week))}>
      <ul className="flex flex-col">
        {week.map((day) => {
          const name = days[day.weekday - 1] ?? String(day.weekday)
          return (
            <li
              key={day.weekday}
              className="grid grid-cols-[minmax(7rem,1fr)_auto] items-center gap-3 border-b border-line py-3 last:border-0 sm:grid-cols-[10rem_auto_1fr]"
            >
              <span className="font-semibold">{name}</span>
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  aria-label={`${name}, ${t('hours.open')}`}
                  className="size-5 accent-ink"
                  checked={day.open}
                  onChange={(e) => change(day.weekday, { open: e.target.checked })}
                />
                {day.open ? t('hours.open') : t('hours.closed')}
              </label>
              {day.open ? (
                <span className="col-span-2 flex items-center gap-2 sm:col-span-1">
                  <input
                    type="time"
                    aria-label={`${name}, ${t('hours.opens')}`}
                    className="min-h-11 rounded-control border border-field-edge bg-surface px-3 text-base"
                    value={day.opensAt}
                    onChange={(e) => change(day.weekday, { opensAt: e.target.value })}
                    required
                  />
                  <span aria-hidden>–</span>
                  <input
                    type="time"
                    aria-label={`${name}, ${t('hours.closes')}`}
                    className="min-h-11 rounded-control border border-field-edge bg-surface px-3 text-base"
                    value={day.closesAt}
                    onChange={(e) => change(day.weekday, { closesAt: e.target.value })}
                    required
                  />
                </span>
              ) : null}
            </li>
          )
        })}
      </ul>
      <p className="text-sm text-ink-3">{t('hours.allDay')}</p>
    </Section>
  )
}
