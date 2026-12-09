import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { SelectField, TextField } from '@/components/Field'
import { fromLocalInput, toLocalInput, useFormat } from '@/features/booking/format'
import { DURATIONS, nextQuarter } from '@/features/listing/BookingCard'
import { VEHICLE_TYPES } from '@/features/listing/lotsApi'
import type { SearchFilters, VehicleType } from './api'

const HOUR = 3_600_000
const PRICES = [1, 2, 3, 5]

/** Reads the map filters from the address (?from&to&vehicle&maxPrice), so a search can be shared. */
export function readFilters(params: URLSearchParams): SearchFilters {
  const vehicle = params.get('vehicle')
  const maxPrice = Number(params.get('maxPrice'))
  return {
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    vehicleType: VEHICLE_TYPES.includes(vehicle as VehicleType)
      ? (vehicle as VehicleType)
      : undefined,
    maxPrice: maxPrice > 0 ? maxPrice : undefined,
  }
}

/**
 * The three map filters of DESIGN.md (M1): when (arrival + how long; empty means now), vehicle type
 * and highest price per hour. They live in the address and the API applies them.
 */
export function MapFilters() {
  const { t } = useTranslation()
  const { t: tl } = useTranslation('listings')
  const format = useFormat()
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const start = filters.from ? toLocalInput(new Date(filters.from)) : ''
  const hours =
    filters.from && filters.to
      ? Math.round((new Date(filters.to).getTime() - new Date(filters.from).getTime()) / HOUR)
      : 2

  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  function setTime(localStart: string, length: number) {
    if (!localStart || Number.isNaN(new Date(localStart).getTime())) {
      update({ from: undefined, to: undefined })
      return
    }
    const from = fromLocalInput(localStart)
    update({ from, to: new Date(new Date(from).getTime() + length * HOUR).toISOString() })
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
      <TextField
        label={t('mapPage.when')}
        type="datetime-local"
        value={start}
        onChange={(e) => setTime(e.target.value, hours)}
      />
      <SelectField
        label={t('mapPage.duration')}
        value={DURATIONS.includes(hours) ? hours : 2}
        onChange={(e) => setTime(start || toLocalInput(nextQuarter()), Number(e.target.value))}
      >
        {DURATIONS.map((value) => (
          <option key={value} value={value}>
            {tl('book.hours', { count: value })}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={t('mapPage.vehicle')}
        value={filters.vehicleType ?? ''}
        onChange={(e) => update({ vehicle: e.target.value })}
      >
        <option value="">{t('mapPage.anyVehicle')}</option>
        {VEHICLE_TYPES.map((type) => (
          <option key={type} value={type}>
            {tl(`features.vehicleTypes.${type}`)}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={t('mapPage.maxPrice')}
        value={filters.maxPrice ?? ''}
        onChange={(e) => update({ maxPrice: e.target.value })}
      >
        <option value="">{t('mapPage.anyPrice')}</option>
        {PRICES.map((price) => (
          <option key={price} value={price}>
            {format.money(price, 'EUR')}
          </option>
        ))}
      </SelectField>
    </div>
  )
}
