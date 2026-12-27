import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LoadError, StatusDot } from '@/components/Feedback'
import { Card, CardLink, Loading } from '@/components/ui'
import { useArrivals } from '@/features/booking/bookingsApi'
import { statusTones, useFormat } from '@/features/booking/format'

const SHOWN = 5

function restOfToday(): [string, string] {
  const midnight = new Date()
  midnight.setHours(24, 0, 0, 0)
  return [new Date().toISOString(), midnight.toISOString()]
}

export function TodayArrivals() {
  const { t } = useTranslation('bookings')
  const format = useFormat()
  const [[from, to]] = useState(restOfToday)
  const arrivals = useArrivals(from, to)
  const next = arrivals.data?.items
    .filter(({ status }) => status === 'Confirmed' || status === 'Active')
    .slice(0, SHOWN)

  return (
    <Card
      title={t('arrivals.today')}
      action={<CardLink to="/owner/arrivals">{t('arrivals.openAll')}</CardLink>}
    >
      {arrivals.isPending ? <Loading /> : null}
      <LoadError query={arrivals} />
      {next?.length === 0 ? <p className="text-ink-3">{t('arrivals.noneToday')}</p> : null}
      {next?.length ? (
        <ul className="-my-3 flex flex-col">
          {next.map((arrival) => (
            <li
              key={arrival.id}
              className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-4 border-b border-line py-3 last:border-0"
            >
              <span className="tabular text-lg font-extrabold">
                {format.time(arrival.startsAt)}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="tabular font-bold tracking-wide">{arrival.vehiclePlate}</span>
                <span className="truncate text-sm text-ink-3">
                  {arrival.locationName}
                  {arrival.spaceLabel
                    ? ` · ${t('arrivals.space', { label: arrival.spaceLabel })}`
                    : ''}
                </span>
              </span>
              <span className="flex flex-col items-end">
                <StatusDot tone={statusTones[arrival.status]}>
                  {t(`status.${arrival.status}`)}
                </StatusDot>
                <span className="tabular text-sm text-ink-3">
                  {t('arrivals.until', { time: format.time(arrival.endsAt) })}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  )
}
