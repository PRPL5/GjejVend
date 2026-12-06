import { Minus, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ErrorMessage, StatusDot } from '@/components/Feedback'
import { Loading } from '@/components/ui'
import { useMyLots, useOccupancy, useSetOccupancy, type Lot } from './lotsApi'
import { SaveError } from './edit/Section'

const roundButton =
  'grid size-14 shrink-0 place-items-center rounded-full border border-field-edge bg-surface text-ink transition-[background-color,transform] duration-150 hover:bg-paper-2 active:scale-95 disabled:pointer-events-none disabled:opacity-40'

/**
 * The owner's live control (M1): for cars that drive in without booking, the owner taps − and the
 * free count drops for search, the map and checkout straight away. M2 and M3 add their own
 * sections (arrivals, earnings) to the same dashboard.
 */
export function FreeSpotControl() {
  const { t } = useTranslation('listings')
  const lots = useMyLots()
  const active = (lots.data ?? []).filter((lot) => lot.listingStatus !== 'Suspended')

  if (lots.isPending) return <Loading />
  if (lots.isError) return <ErrorMessage error={lots.error} onRetry={() => void lots.refetch()} />
  if (active.length === 0) return null

  return (
    <section className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sh-2 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
          {t('control.title')}
        </h2>
        <p className="max-w-[52ch] text-ink-2">{t('control.sub')}</p>
      </div>
      <ul className="flex flex-col">
        {active.map((lot) => (
          <li key={lot.id} className="border-b border-line py-4 first:pt-0 last:border-0 last:pb-0">
            <LotControl lot={lot} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function LotControl({ lot }: { lot: Lot }) {
  const { t } = useTranslation('listings')
  const bySpots = lot.inventoryMode === 'Spaces'
  const occupancy = useOccupancy(lot.id, !bySpots)
  const save = useSetOccupancy(lot.id)

  const name = <span className="font-semibold">{lot.name}</span>
  if (bySpots) {
    return (
      <div className="flex flex-col gap-1">
        {name}
        <p className="text-sm text-ink-2">
          {t('control.bySpots')}{' '}
          <Link to={`/owner/listings/${lot.id}`}>{t('control.editSpots')}</Link>
        </p>
      </div>
    )
  }
  if (occupancy.isPending)
    return (
      <div className="flex flex-col gap-2">
        {name}
        <Loading />
      </div>
    )
  if (occupancy.isError) {
    return (
      <div className="flex flex-col gap-2">
        {name}
        <ErrorMessage error={occupancy.error} onRetry={() => void occupancy.refetch()} />
      </div>
    )
  }

  const total = occupancy.data.totalCapacity ?? 0
  const taken = occupancy.data.offlineOccupied ?? 0
  const free = Math.max(0, occupancy.data.availableOnline ?? total - taken)
  const set = (next: number) => save.mutate(Math.min(total, Math.max(0, next)))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          {name}
          <StatusDot tone={free === 0 ? 'danger' : free <= 5 ? 'warning' : 'available'}>
            {free === 0 ? t('control.full') : t('control.free', { count: free, total })}
          </StatusDot>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className={roundButton}
            aria-label={t('control.carIn', { name: lot.name })}
            disabled={free === 0 || save.isPending}
            onClick={() => set(taken + 1)}
          >
            <Minus aria-hidden className="size-6" />
          </button>
          <output
            aria-live="polite"
            aria-label={t('control.freeLabel', { name: lot.name })}
            className="tabular w-16 rounded-2xl bg-lime py-2 text-center font-display text-4xl leading-none font-extrabold tracking-[-0.04em] text-lime-ink"
          >
            {free}
          </output>
          <button
            type="button"
            className={roundButton}
            aria-label={t('control.carOut', { name: lot.name })}
            disabled={taken === 0 || save.isPending}
            onClick={() => set(taken - 1)}
          >
            <Plus aria-hidden className="size-6" />
          </button>
        </div>
      </div>
      {save.error ? <SaveError error={save.error} /> : null}
    </div>
  )
}
