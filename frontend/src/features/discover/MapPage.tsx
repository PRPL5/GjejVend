import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState, LoadError } from '@/components/Feedback'
import { Button, buttonClass, Loading } from '@/components/ui'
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
import { PAGE_SIZE } from '@/lib/paging'

type Sort = 'near' | 'cheap'

const POINTING_DELAY_MS = 100
const LIST_BESIDE_MAP = '(min-width: 64rem)'

const SHEET_LOW = 0
const SHEET_HALF = 1
const HALF = 0.46
const SHEET_STEPS = [
  { height: '5.5rem', next: 'mapPage.openList' },
  { height: `${HALF * 100}%`, next: 'mapPage.expandList' },
  { height: 'calc(100% - 5.5rem)', next: 'mapPage.lowerList' },
] as const

const pinsAboveSheet = () =>
  window.matchMedia(LIST_BESIDE_MAP).matches
    ? undefined
    : { top: 64, bottom: window.innerHeight * HALF, side: 48 }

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
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [step, setStep] = useState(SHEET_HALF)
  const [fitPadding] = useState(pinsAboveSheet)
  const sheet = SHEET_STEPS[step]!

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
  const shown = Math.max(visible, selected ? hits.indexOf(selected) + 1 : 0)
  const query = from && to ? `?${new URLSearchParams({ from, to })}` : ''

  function open(hit: SearchHit) {
    navigate(`${lotPath(hit)}${query}`, { state: { hit } })
  }

  const pointing = useRef<ReturnType<typeof setTimeout>>(undefined)

  function pointAt(hit?: SearchHit) {
    clearTimeout(pointing.current)
    if (!hit) return
    pointing.current = setTimeout(() => {
      flushSync(() => setSelectedId(hit.locationId))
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
    <main
      style={{ '--sheet': sheet.height } as CSSProperties}
      className="relative h-[calc(100dvh-4.5rem)] max-lg:overflow-clip lg:grid lg:grid-cols-[26.25rem_minmax(0,1fr)]"
    >
      <section className="flex min-h-0 flex-col max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:h-(--sheet) max-lg:rounded-t-card max-lg:border-t max-lg:border-line max-lg:bg-paper max-lg:shadow-sh-2 max-lg:transition-[height] max-lg:duration-(--duration-enter) max-lg:ease-(--ease-out)">
        <div className="relative flex shrink-0 flex-col gap-2 px-4 pt-2 pb-3 sm:px-6 lg:pt-4">
          <span aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-line-strong lg:hidden" />
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="min-w-0 truncate font-display text-3xl font-extrabold tracking-[-0.03em]">
              {hood ?? t('nav.map')}
            </h1>
            <span className="shrink-0 text-sm text-ink-3">
              {t('mapPage.count', { count: hits.length })}
            </span>
          </div>
          <button
            type="button"
            aria-label={t(sheet.next)}
            onClick={() => setStep((step + 1) % SHEET_STEPS.length)}
            className="absolute inset-0 rounded-t-card focus-visible:-outline-offset-2 lg:hidden"
          />
        </div>

        <div
          className={`flex min-h-0 flex-1 flex-col gap-4 px-4 pb-6 max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:transition-[visibility] max-lg:duration-(--duration-enter) sm:px-6 ${
            step === SHEET_LOW ? 'max-lg:invisible' : ''
          }`}
        >
          <div className="flex flex-col gap-3">
            <MapFilters />
            <div className="flex items-center justify-between gap-2 text-sm">
              <button
                type="button"
                aria-pressed={onlyFree}
                className={chip(onlyFree)}
                onClick={() => setOnlyFree(!onlyFree)}
              >
                {t('mapPage.filterFree')}
              </button>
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
          <LoadError query={search} />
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

          <ul className="-mx-2 flex flex-col gap-1 px-2 pb-2 motion-safe:scroll-smooth lg:min-h-0 lg:overflow-y-auto">
            {hits.slice(0, shown).map((hit) => {
              const on = hit.locationId === selectedId
              return (
                <li key={hit.locationId} id={`lot-${hit.locationId}`}>
                  <Link
                    to={`${lotPath(hit)}${query}`}
                    state={{ hit }}
                    onMouseEnter={() => setSelectedId(hit.locationId)}
                    onFocus={() => setSelectedId(hit.locationId)}
                    className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border p-3 text-ink no-underline transition-colors ${
                      on
                        ? 'border-ink bg-surface shadow-sh-1'
                        : 'border-transparent hover:bg-paper-2'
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
            {hits.length > shown ? (
              <li className="flex justify-center pt-2">
                <Button variant="secondary" onClick={() => setVisible(shown + PAGE_SIZE)}>
                  {t('common.more')}
                </Button>
              </li>
            ) : null}
          </ul>
        </div>
      </section>

      <div className="relative max-lg:h-full">
        <LotMap
          hits={hits}
          selectedId={selectedId}
          onSelect={open}
          onMove={setBounds}
          onPoint={pointAt}
          me={me}
          fitPadding={fitPadding}
          label={t('discover.mapLabel')}
          className="absolute inset-0 max-lg:[&_.leaflet-bottom]:bottom-(--sheet)!"
        />
        {selected ? (
          <div className="absolute bottom-4 left-4 z-10 flex w-[min(23.75rem,calc(100%-2rem))] flex-col gap-3 rounded-card bg-surface p-4 shadow-sh-2 max-lg:hidden">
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
