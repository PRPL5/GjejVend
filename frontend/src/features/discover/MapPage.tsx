import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorMessage } from '@/components/Feedback'
import { buttonClass, Loading } from '@/components/ui'
import {
  CITY_CENTER,
  freeSpots,
  metersFrom,
  searchableArea,
  useMapSearch,
  type Bounds,
  type SearchHit,
} from '@/features/search/api'
import { lotPath, useLotLabels } from '@/features/search/labels'
import { LotMap } from '@/features/search/LotMap'
import { MapFilters, readFilters } from '@/features/search/MapFilters'
import { useMyLocation } from '@/features/search/useMyLocation'

type Sort = 'near' | 'cheap'

const POINTING_DELAY_MS = 100
const LIST_BESIDE_MAP = '(min-width: 64rem)'

const chip = (on: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-colors ${
    on ? 'bg-ink text-surface' : 'border border-line-strong bg-surface text-ink hover:border-ink'
  }`

export function MapPage() {
  const { t } = useTranslation()
  const labels = useLotLabels()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const { from, to } = filters
  const hood = params.get('hood')
  const [bounds, setBounds] = useState<Bounds>()
  const search = useMapSearch(filters, searchableArea(bounds))
  const [onlyFree, setOnlyFree] = useState(false)
  const [sort, setSort] = useState<Sort>('near')
  const [selectedId, setSelectedId] = useState<string>()

  const me = useMyLocation()

  const hits = useMemo(() => {
    const origin = me ?? CITY_CENTER
    const all = (search.data ?? []).filter(
      (hit) => (!hood || hit.neighbourhood === hood) && (!onlyFree || freeSpots(hit) > 0),
    )
    return all.sort((a, b) =>
      sort === 'near'
        ? metersFrom(origin, a) - metersFrom(origin, b)
        : (a.hourlyRate ?? Infinity) - (b.hourlyRate ?? Infinity),
    )
  }, [search.data, hood, onlyFree, sort, me])

  const selected = hits.find((hit) => hit.locationId === selectedId)
  const query = from && to ? `?${new URLSearchParams({ from, to })}` : ''

  function open(hit: SearchHit) {
    navigate(`${lotPath(hit)}${query}`, { state: { hit } })
  }

  const pointing = useRef<ReturnType<typeof setTimeout>>(undefined)

  function pointAt(hit?: SearchHit) {
    clearTimeout(pointing.current)
    if (!hit) return
    pointing.current = setTimeout(() => {
      setSelectedId(hit.locationId)
      if (window.matchMedia(LIST_BESIDE_MAP).matches)
        document.getElementById(`lot-${hit.locationId}`)?.scrollIntoView({ block: 'nearest' })
    }, POINTING_DELAY_MS)
  }

  function clearFilters() {
    setOnlyFree(false)
    const next = new URLSearchParams()
    if (hood) next.set('hood', hood)
    setParams(next, { replace: true })
  }

  return (
    <main className="grid lg:h-[calc(100dvh-4.5rem)] lg:grid-cols-[26.25rem_minmax(0,1fr)]">
      <section className="flex min-h-0 flex-col gap-4 px-4 pt-4 pb-6 max-lg:order-2 sm:px-6">
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em]">
            {hood ?? t('nav.map')}
          </h1>
          <MapFilters />
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
            <button
              type="button"
              aria-pressed={onlyFree}
              className={chip(onlyFree)}
              onClick={() => setOnlyFree(!onlyFree)}
            >
              {t('mapPage.filterFree')}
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
                  className={`min-h-11 rounded-full px-3 font-semibold ${sort === value ? 'bg-paper-3 text-ink' : 'text-ink-3 hover:text-ink'}`}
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
            <span className="flex flex-col items-start gap-1">
              {t('mapPage.noMatch')}
              <button
                type="button"
                className="font-semibold text-ink underline underline-offset-3"
                onClick={clearFilters}
              >
                {t('mapPage.clear')}
              </button>
            </span>
          </EmptyState>
        ) : null}

        <ul className="-mx-2 flex min-h-0 flex-col gap-1 overflow-y-auto px-2 pb-2 motion-safe:scroll-smooth">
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
                      {labels.status(hit)},{' '}
                      {t(me ? 'mapPage.fromYou' : 'lot.distance', { km: labels.km(hit, me) })}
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
          onSelect={open}
          onMove={setBounds}
          onPoint={pointAt}
          me={me}
          label={t('discover.mapLabel')}
          className="absolute inset-0"
        />
        {selected ? (
          <div className="absolute bottom-4 left-4 z-10 flex w-[min(23.75rem,calc(100%-2rem))] flex-col gap-3 rounded-card bg-surface p-4 shadow-sh-2">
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
    </main>
  )
}
