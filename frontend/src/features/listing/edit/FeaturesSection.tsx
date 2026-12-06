import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorMessage } from '@/components/Feedback'
import { Loading } from '@/components/ui'
import {
  useAmenities,
  useFeatures,
  useSaveAmenities,
  useSaveVehicleTypes,
  VEHICLE_TYPES,
  type Amenity,
  type LotFeatures,
  type VehicleType,
} from '../lotsApi'
import { Section } from './Section'

/** Amenities from the shared catalogue and the vehicle types the lot accepts. */
export function FeaturesSection({ locationId }: { locationId: string }) {
  const { t } = useTranslation('listings')
  const catalogue = useAmenities()
  const features = useFeatures(locationId)
  const error = catalogue.error ?? features.error

  return (
    <>
      {catalogue.isPending || features.isPending ? <Loading /> : null}
      {error ? (
        <ErrorMessage
          error={error}
          onRetry={() => {
            void catalogue.refetch()
            void features.refetch()
          }}
        />
      ) : null}
      {catalogue.isSuccess && features.isSuccess ? (
        <FeaturesForm
          locationId={locationId}
          catalogue={catalogue.data}
          saved={features.data}
          title={t('edit.sections.features')}
        />
      ) : null}
    </>
  )
}

const toggle = <T,>(list: T[], item: T, on: boolean) =>
  on ? [...list, item] : list.filter((x) => x !== item)

function FeaturesForm({
  locationId,
  catalogue,
  saved,
  title,
}: {
  locationId: string
  catalogue: Amenity[]
  saved: LotFeatures
  title: string
}) {
  const { t } = useTranslation('listings')
  const saveAmenities = useSaveAmenities(locationId)
  const saveVehicles = useSaveVehicleTypes(locationId)
  const [amenities, setAmenities] = useState<string[]>(saved.amenities ?? [])
  const [vehicles, setVehicles] = useState<VehicleType[]>(saved.vehicleTypes ?? [])
  const save = {
    isPending: saveAmenities.isPending || saveVehicles.isPending,
    isSuccess: saveAmenities.isSuccess && saveVehicles.isSuccess,
    error: saveAmenities.error ?? saveVehicles.error,
  }
  const reset = () => {
    saveAmenities.reset()
    saveVehicles.reset()
  }

  return (
    <Section
      title={title}
      save={save}
      onSubmit={() => {
        saveAmenities.mutate(amenities)
        saveVehicles.mutate(vehicles)
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">{t('features.amenities')}</legend>
        <div className="grid gap-x-6 sm:grid-cols-2">
          {catalogue.map((amenity) => (
            <label
              key={amenity.code}
              className="flex min-h-11 items-center gap-2 text-sm font-medium"
            >
              <input
                type="checkbox"
                className="size-5 accent-ink"
                checked={amenities.includes(amenity.code ?? '')}
                onChange={(e) => {
                  reset()
                  setAmenities(toggle(amenities, amenity.code ?? '', e.target.checked))
                }}
              />
              {amenity.name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2 border-t border-line pt-4">
        <legend className="mb-2 pt-4 font-semibold">{t('features.vehicles')}</legend>
        <div className="flex flex-wrap gap-x-6">
          {VEHICLE_TYPES.map((type) => (
            <label key={type} className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="size-5 accent-ink"
                checked={vehicles.includes(type)}
                onChange={(e) => {
                  reset()
                  setVehicles(toggle(vehicles, type, e.target.checked))
                }}
              />
              {t(`features.vehicleTypes.${type}`)}
            </label>
          ))}
        </div>
        <p className="text-sm text-ink-3">{t('features.vehiclesHint')}</p>
      </fieldset>
    </Section>
  )
}
