import { useTranslation } from 'react-i18next'
import { useFormat } from '@/features/booking/format'
import { CITY_CENTER, metersFrom, type SearchHit } from './api'

export function useLotLabels() {
  const { t } = useTranslation()
  const format = useFormat()
  return {
    price: (hit: SearchHit) =>
      hit.hourlyRate != null ? format.money(hit.hourlyRate, hit.currency ?? 'EUR') : '—',
    status: (hit: SearchHit) => {
      if (hit.isOpen === false) return t('discover.status.closed')
      if (hit.freeCapacity == null) return t('discover.status.unknown')
      if (hit.freeCapacity === 0) return t('discover.status.full')
      return t('discover.status.free', { count: hit.freeCapacity })
    },
    km: (hit: SearchHit, origin = CITY_CENTER) => (metersFrom(origin, hit) / 1000).toFixed(1),
  }
}

export const lotPath = (hit: SearchHit) => `/parking/${hit.locationId}`
