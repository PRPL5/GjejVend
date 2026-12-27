import { Heart } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'
import { useIsFavorite, useToggleFavorite } from '@/features/booking/bookingsApi'

export function FavoriteButton({ locationId }: { locationId: string }) {
  const { t } = useTranslation('bookings')
  const favorite = useIsFavorite(locationId)
  const toggle = useToggleFavorite()
  const saved = favorite.data?.saved ?? false

  return (
    <Button
      variant="secondary"
      type="button"
      aria-pressed={saved}
      disabled={!favorite.isSuccess}
      onClick={() => toggle.mutate({ locationId, saved })}
    >
      <Heart aria-hidden className={`size-4 ${saved ? 'fill-ink' : ''}`} />
      {saved ? t('favorites.saved') : t('favorites.save')}
    </Button>
  )
}
