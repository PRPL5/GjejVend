import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorMessage } from '@/components/Feedback'
import { buttonClass, Loading } from '@/components/ui'
import { useFormat } from '@/features/booking/format'
import { useCitySearch, type SearchHit } from '@/features/search/api'
import { lotPath, useLotLabels } from '@/features/search/labels'
import { LotMap } from '@/features/search/LotMap'

const CHEAP_PRICE = 1

type Sort = 'near' | 'cheap'

const chip = (on: boolean) =>
  `inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-colors ${
    on ? 'bg-ink text-surface' : 'border border-line-strong bg-surface text-ink hover:border-ink'
  }`

export function MapPage() {
  const { t } = useTranslation()
  const format = useFormat()
  const labels = useLotLabels()
  const [params] = useSearchParams()
  const from = params.get('from') ?? undefined
  const to = params.get('to') ?? undefined
  const hood = params.get('hood')
  const search = useCitySearch({ from, to })
  const [onlyFree, setOnlyFree] = useState(false)
  const [onlyCheap, setOnlyCheap] = useState(false)
  const [sort, setSort] = useState<Sort>('near')
  const [selectedId, setSelectedId] = useState<string>()

  const hits = useMemo(() => {
    const all = (search.data ?? []).filter(
      (hit) =>
        (!hood || hit.neighbourhood === hood) &&
        (!onlyFree || (hit.freeCapacity ?? 0) > 0) &&
        (!onlyCheap || (hit.hourlyRate ?? Infinity) < CHEAP_PRICE),
    )
    return all.sort((a, b) =>
      sort === 'near'
        ? (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0)
        : (a.hourlyRate ?? Infinity) - (b.hourlyRate ?? Infinity),
    )
  }, [search.data, hood, onlyFree, onlyCheap, sort])

  const selected = hits.find((hit) => hit.locationId === selectedId)
  const query = from && to ? `?${new URLSearchParams({ from, to })}` : ''

  function select(hit: SearchHit) {
    setSelectedId(hit.locationId)
    document.getElementById(`lot-${hit.locationId}`)?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <div className="grid lg:h-[calc(100dvh-4.5rem)] lg:grid-cols-[26.25rem_minmax(0,1fr)]">
      <section className="flex min-h-0 flex-col gap-4 px-4 pt-4 pb-6 max-lg:order-2 sm:px-6">
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em]">
            {hood ?? t('nav.map')}
          </h1>
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
            <button
              type="button"
              aria-pressed={onlyFree}
              className={chip(onlyFree)}
              onClick={() => setOnlyFree(!onlyFree)}
            >
              {t('mapPage.filterFree')}
            </button>
            <button
              type="button"
              aria-pressed={onlyCheap}
              className={chip(onlyCheap)}
              onClick={() => setOnlyCheap(!onlyCheap)}
            >
              {t('mapPage.filterCheap', { price: format.money(CHEAP_PRICE, 'EUR') })}
            </button>
          </div>
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="text-ink-3">{t('mapPage.count', { count: hits.length })}</span>
            <div role="group" className="flex gap-1">
              {(['near', 'cheap'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={sort === value}
                  onClick={() => setSort(value)}
                  className={`min-h-9 rounded-full px-3 font-semibold ${sort === value ? 'bg-paper-3 text-ink' : 'text-ink-3 hover:text-ink'}`}
                >
                  {value === 'near' ? t('mapPage.sortNear') : t('mapPage.sortCheap')}
                </button>
              ))}
            </div>
          </div>
        </div>

        {search.isPending ? <Loading /> : null}
        {search.isError ? (
          <ErrorMessage error={search.error} onRetry={() => void search.refetch()} />
        ) : null}
        {search.isSuccess && hits.length === 0 ? (
          <EmptyState>
            {search.data.length === 0 ? (
              t('discover.empty')
            ) : (
              <span className="flex flex-col items-start gap-1">
                {t('mapPage.noMatch')}
                <button
                  type="button"
                  className="font-semibold text-ink underline underline-offset-3"
                  onClick={() => {
                    setOnlyFree(false)
                    setOnlyCheap(false)
                  }}
                >
                  {t('mapPage.clear')}
                </button>
              </span>
            )}
          </EmptyState>
        ) : null}

        <ul className="-mx-2 flex min-h-0 flex-col gap-1 overflow-y-auto px-2 pb-2">
          {hits.map((hit) => {
            const on = hit.locationId === selectedId
            return (
              <li key={hit.locationId} id={`lot-${hit.locationId}`}>
                <Link
                  to={`${lotPath(hit)}${query}`}
                  state={{ hit }}
                  onMouseEnter={() => setSelectedId(hit.locationId)}
                  onFocus={() => setSelectedId(hit.locationId)}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border p-3 text-ink no-underline transition-colors ${
                    on ? 'border-ink bg-surface shadow-sh-1' : 'border-transparent hover:bg-paper-2'
                  }`}
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="truncate font-semibold">{hit.name}</span>
                    <span className="text-sm text-ink-3">
                      {labels.status(hit)}, {t('discover.km', { km: labels.km(hit) })}
                    </span>
                  </span>
                  <span className="flex flex-col items-end">
                    <span className="tabular text-lg font-extrabold">{labels.price(hit)}</span>
                    <span className="text-xs text-ink-3">{t('discover.perHourShort')}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="relative h-[55dvh] lg:h-auto">
        <LotMap
          hits={hits}
          selectedId={selectedId}
          onSelect={select}
          label={t('discover.mapLabel')}
          className="absolute inset-0"
        />
        {selected ? (
          <div className="absolute bottom-4 left-4 z-[600] flex w-[min(23.75rem,calc(100%-2rem))] flex-col gap-3 rounded-card bg-surface p-4 shadow-sh-2">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate font-semibold">{selected.name}</span>
                <span className="text-sm text-ink-3">{labels.status(selected)}</span>
              </div>
              <span className="tabular text-xl font-extrabold">{labels.price(selected)}</span>
            </div>
            <Link
              to={`${lotPath(selected)}${query}`}
              state={{ hit: selected }}
              className={buttonClass('primary')}
            >
              {t('mapPage.view')}
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  )
}
