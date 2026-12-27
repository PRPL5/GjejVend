import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LoadError } from '@/components/Feedback'
import { useFormat } from '@/features/booking/format'
import { DayBars } from './DayBars'
import { changeFrom, RANGES, total, type Day, type Measure } from './days'

type Fact = { label: string; value: string }

export function EarningsCard({
  title,
  measure,
  query,
  facts,
}: {
  title: string
  measure: Measure
  query: { data: Day[] | undefined; error: unknown; refetch: () => unknown }
  facts: (days: Day[]) => Fact[]
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const [range, setRange] = useState<(typeof RANGES)[number]>(7)
  const days = query.data?.slice(-range) ?? []
  const amount = total(days, measure)
  const change = changeFrom(total(query.data?.slice(-2 * range, -range) ?? [], measure), amount)

  return (
    <section className="flex flex-col gap-6 rounded-card bg-ink p-5 text-surface shadow-sh-2 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">{title}</h2>
        <div
          role="group"
          aria-label={t('earnings.range')}
          className="flex rounded-full bg-ink-2 p-1"
        >
          {RANGES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={range === value}
              onClick={() => setRange(value)}
              className={`min-h-9 rounded-full px-3 text-sm font-semibold transition-colors focus-visible:outline-lime ${
                range === value ? 'bg-surface text-ink' : 'text-ink-muted hover:text-surface'
              }`}
            >
              {t('earnings.days', { count: value })}
            </button>
          ))}
        </div>
      </div>
      <LoadError query={query} />
      {query.data ? (
        <>
          <div className="flex flex-col gap-1">
            <p className="font-display text-5xl font-extrabold tracking-[-0.04em]">
              {format.money(amount, 'EUR')}
            </p>
            <p className="text-ink-muted">
              {change
                ? t('earnings.change', { change, count: range })
                : t('earnings.lastDays', { count: range })}
            </p>
          </div>
          <DayBars days={days} measure={measure} label={t('earnings.chart', { title })} />
          <dl className="grid grid-cols-3 gap-4 border-t border-ink-2 pt-4">
            {facts(days).map((fact) => (
              <div key={fact.label} className="flex flex-col justify-between gap-0.5">
                <dt className="text-sm text-ink-muted">{fact.label}</dt>
                <dd className="text-lg font-bold">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : query.error ? null : (
        <div aria-hidden className="h-80 animate-skeleton rounded-2xl bg-ink-2" />
      )}
    </section>
  )
}
