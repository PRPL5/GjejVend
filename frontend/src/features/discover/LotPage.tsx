import { ChevronLeft, Star } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorMessage } from '@/components/Feedback'
import { Loading } from '@/components/ui'
import { useFormat } from '@/features/booking/format'
import { BookingCard } from '@/features/listing/BookingCard'
import { LotArrival, LotReviews } from '@/features/listing/LotAbout'
import { OpeningHours } from '@/features/listing/OpeningHours'
import { ReportButton } from '@/features/moderation/ReportButton'
import { useCitySearch, type SearchHit } from '@/features/search/api'
import { useLotLabels } from '@/features/search/labels'
import { LotMap } from '@/features/search/LotMap'
import { Gallery } from './Gallery'
import { PriceBar } from './PriceBar'

function LotDetail({ hit }: { hit: SearchHit }) {
  const { t } = useTranslation()
  const format = useFormat()
  const labels = useLotLabels()
  const [params] = useSearchParams()
  const query = params.toString()
  const hits = useMemo(() => [hit], [hit])
  const bookingCard = useRef<HTMLElement>(null)

  return (
    <article className="flex flex-col gap-8">
      <Link
        to={`/map${query ? `?${query}` : ''}`}
        className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-ink-2 no-underline hover:text-ink"
      >
        <ChevronLeft aria-hidden className="size-4" />
        {t('lot.back')}
      </Link>
      <header className="flex flex-col gap-3">
        <h1 className="font-display text-4xl font-extrabold tracking-[-0.035em] sm:text-5xl">
          {hit.name}
        </h1>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-ink-3">
          <span>{[hit.addressLine, hit.neighbourhood].filter(Boolean).join(', ')}</span>
          <span className="inline-flex items-center gap-1 font-semibold text-ink">
            <Star aria-hidden className="size-4 fill-ink" />
            {(hit.ratingCount ?? 0) > 0
              ? t('lot.rating', {
                  avg: (hit.ratingAverage ?? 0).toFixed(1),
                  count: hit.ratingCount,
                })
              : t('lot.noRating')}
          </span>
          {hit.parkingType ? (
            <span className="rounded-full bg-paper-2 px-3 py-1 text-sm font-semibold text-ink-2">
              {t(`lot.types.${hit.parkingType}`)}
            </span>
          ) : null}
        </p>
        <div className="self-start empty:hidden">
          <ReportButton target={{ locationId: hit.locationId }} />
        </div>
      </header>

      <Gallery locationId={hit.locationId} name={hit.name ?? ''} />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-6 rounded-card bg-surface p-6 shadow-sh-1">
            <span className="tabular rounded-2xl bg-lime px-4 py-2 font-display text-5xl leading-none font-extrabold tracking-[-0.04em] text-lime-ink">
              {hit.freeCapacity ?? '—'}
            </span>
            <span className="flex flex-col gap-1">
              <span className="font-semibold">{labels.status(hit)}</span>
              <span className="text-sm text-ink-3">
                {t('lot.distance', { km: labels.km(hit) })}
              </span>
            </span>
          </div>
          <OpeningHours locationId={hit.locationId} />
          <LotArrival locationId={hit.locationId} />
          <LotReviews locationId={hit.locationId} />
          <LotMap
            hits={hits}
            selectedId={hit.locationId}
            label={t('discover.mapLabel')}
            className="h-80 overflow-hidden rounded-card shadow-sh-1"
          />
        </div>

        <aside
          ref={bookingCard}
          tabIndex={-1}
          className="flex scroll-mt-24 flex-col gap-4 rounded-card bg-surface p-6 shadow-sh-2 lg:sticky lg:top-24"
        >
          <BookingCard
            locationId={hit.locationId}
            hourlyPrice={labels.price(hit)}
            params={params}
          />
          {hit.dailyRate != null ? (
            <p className="text-sm text-ink-3">
              {t('lot.daily', { price: format.money(hit.dailyRate, hit.currency ?? 'EUR') })}
            </p>
          ) : null}
        </aside>
      </div>
      <PriceBar price={labels.price(hit)} cardRef={bookingCard} />
    </article>
  )
}

export function LotPage() {
  const { t } = useTranslation()
  const { locationId = '' } = useParams()
  const passed = (useLocation().state as { hit?: SearchHit } | null)?.hit
  const search = useCitySearch()
  const hit =
    passed?.locationId === locationId
      ? passed
      : search.data?.find((item) => item.locationId === locationId)

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-8 pb-16 sm:px-6">
      {hit ? <LotDetail hit={hit} /> : null}
      {!hit && search.isPending ? <Loading /> : null}
      {!hit && search.isError ? (
        <ErrorMessage error={search.error} onRetry={() => void search.refetch()} />
      ) : null}
      {!hit && search.isSuccess ? (
        <EmptyState>
          <span className="flex flex-col items-start gap-1">
            {t('lot.notFound')}
            <Link to="/map" className="font-semibold text-ink underline underline-offset-3">
              {t('lot.findAnother')}
            </Link>
          </span>
        </EmptyState>
      ) : null}
    </main>
  )
}
