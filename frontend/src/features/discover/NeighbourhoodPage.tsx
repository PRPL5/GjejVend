import { ChevronLeft } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { EmptyState, ErrorMessage } from '@/components/Feedback'
import { buttonClass, Loading } from '@/components/ui'
import { freeSpots, nearbyNeighbourhoods, useCitySearch } from '@/features/search/api'
import { lotPath, useLotLabels } from '@/features/search/labels'
import { LotMap } from '@/features/search/LotMap'

export function NeighbourhoodPage() {
  const { t } = useTranslation()
  const labels = useLotLabels()
  const { name = '' } = useParams()
  const search = useCitySearch()
  const lots = useMemo(
    () => (search.data ?? []).filter((hit) => hit.neighbourhood === name),
    [search.data, name],
  )
  const nearby = useMemo(() => nearbyNeighbourhoods(search.data ?? [], name), [search.data, name])
  const free = lots.reduce((sum, lot) => sum + freeSpots(lot), 0)
  const cheapest = lots
    .filter((lot) => lot.hourlyRate != null)
    .sort((a, b) => (a.hourlyRate ?? 0) - (b.hourlyRate ?? 0))[0]

  const facts = [
    { value: String(lots.length), label: t('hood.lots') },
    { value: String(free), label: t('hood.free') },
    { value: cheapest ? labels.price(cheapest) : '—', label: t('hood.from') },
  ]

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 pt-10 pb-16 sm:px-6">
      <section className="flex flex-col items-center gap-6 text-center">
        <Link
          to="/map"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink-2 no-underline hover:text-ink"
        >
          <ChevronLeft aria-hidden className="size-4" />
          {t('hood.back')}
        </Link>
        <h1 className="max-w-[14ch] font-display text-[clamp(2.75rem,5vw+1rem,5.25rem)] leading-[0.98] font-extrabold tracking-[-0.045em] text-balance">
          {t('hood.title', { name })}
        </h1>
        <p className="max-w-[52ch] text-lg text-ink-3">{t('hood.sub', { name })}</p>
        <dl className="flex w-full justify-center gap-2 sm:gap-4">
          {facts.map((fact) => (
            <div
              key={fact.label}
              className="flex min-w-0 flex-1 flex-col-reverse items-center gap-1 rounded-card bg-surface px-2 py-4 shadow-sh-1 sm:max-w-44 sm:px-6"
            >
              <dt className="text-sm text-ink-3">{fact.label}</dt>
              <dd className="tabular font-display text-2xl font-extrabold tracking-[-0.04em] sm:text-4xl">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
        <Link
          to={`/map?${new URLSearchParams({ hood: name })}`}
          className={buttonClass('primary', 'min-h-14 px-8 text-lg')}
        >
          {t('hood.onMap')}
        </Link>
      </section>

      {search.isPending ? <Loading /> : null}
      {search.isError ? (
        <ErrorMessage error={search.error} onRetry={() => void search.refetch()} />
      ) : null}
      {search.isSuccess && lots.length === 0 ? (
        <EmptyState>{t('discover.empty')}</EmptyState>
      ) : null}

      {lots.length > 0 ? (
        <>
          <LotMap
            hits={lots}
            label={t('discover.mapLabel')}
            className="h-[clamp(22.5rem,52dvh,32.5rem)] overflow-hidden rounded-card shadow-sh-2"
          />
          <section className="flex flex-col gap-4">
            <h2 className="font-display text-2xl font-extrabold tracking-[-0.025em]">
              {t('hood.listTitle', { name })}
            </h2>
            <ul className="rounded-card bg-surface px-5 shadow-sh-1 sm:px-6">
              {lots.map((lot) => (
                <li key={lot.locationId} className="border-b border-line last:border-0">
                  <Link
                    to={lotPath(lot)}
                    state={{ hit: lot }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-4 text-ink no-underline"
                  >
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="font-semibold">{lot.name}</span>
                      <span className="text-sm text-ink-3">{labels.status(lot)}</span>
                    </span>
                    <span className="tabular text-lg font-extrabold">{labels.price(lot)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}

      {nearby.length > 0 ? (
        <nav aria-labelledby="nearby-hoods" className="flex flex-col gap-4">
          <h2
            id="nearby-hoods"
            className="font-display text-2xl font-extrabold tracking-[-0.025em]"
          >
            {t('hood.nearby')}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            {nearby.map((hood) => (
              <li key={hood.name}>
                <Link
                  to={`/neighbourhood/${encodeURIComponent(hood.name)}`}
                  className="flex flex-col gap-1 rounded-card bg-surface p-5 text-ink no-underline shadow-sh-1 transition-shadow hover:shadow-sh-2"
                >
                  <span className="font-display text-xl font-extrabold tracking-[-0.02em]">
                    {hood.name}
                  </span>
                  <span className="text-sm text-ink-3">
                    {t('hood.nearbyCount', { count: hood.lots.length })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </main>
  )
}
