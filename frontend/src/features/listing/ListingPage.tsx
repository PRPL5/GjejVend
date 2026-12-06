import 'leaflet/dist/leaflet.css'
import { divIcon } from 'leaflet'
import { CircleCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { MapContainer, Marker, useMapEvents } from 'react-leaflet'
import { ErrorNotice, Button, buttonClass, PageHeader } from '@/components/ui'
import { SelectField, TextAreaField, TextField } from '@/components/Field'
import { CITY_CENTER } from '@/features/search/api'
import { MapTiles } from '@/features/search/LotMap'
import { useCreateListing, type ListingDraft, type ParkingType } from './api'

const PARKING_TYPES: ParkingType[] = [
  'OutdoorLot',
  'Garage',
  'Indoor',
  'PrivateSpace',
  'Commercial',
]
const pinIcon = divIcon({
  className: 'lot-pin',
  iconSize: [0, 0],
  html: '<span class="marker sel"></span>',
})

const initialDraft: ListingDraft = {
  providerType: 'Individual',
  providerName: '',
  contactPhone: '',
  name: '',
  parkingType: 'OutdoorLot',
  totalCapacity: 10,
  addressLine: '',
  neighbourhood: '',
  latitude: 0,
  longitude: 0,
  arrivalInstructions: '',
  hourlyRate: 1,
  dailyRate: null,
  opensAt: '07:00',
  closesAt: '22:00',
}

function PickOnClick({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (event) => onPick(event.latlng.lat, event.latlng.lng) })
  return null
}

export function ListingPage() {
  const { t } = useTranslation()
  const [step, setStep] = useState(1)
  const [draft, setDraft] = useState(initialDraft)
  const [pinError, setPinError] = useState(false)
  const create = useCreateListing()
  const set = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))
  const hasPin = draft.latitude !== 0 && draft.longitude !== 0

  function submit(event: FormEvent) {
    event.preventDefault()
    if (step === 2 && !hasPin) {
      setPinError(true)
      return
    }
    if (step < 3) {
      setStep(step + 1)
      return
    }
    create.mutate(draft)
  }

  if (create.isSuccess) {
    return (
      <section className="flex flex-col items-start gap-4 rounded-card bg-surface p-6 shadow-sh-2 sm:p-8">
        <CircleCheck aria-hidden className="size-10 text-available" />
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em]">
          {t('listing.doneTitle')}
        </h1>
        <p className="max-w-[52ch] text-ink-3">{t('listing.doneText')}</p>
        <Link to="/owner" className={buttonClass('primary')}>
          {t('listing.openDashboard')}
        </Link>
      </section>
    )
  }

  const title = t(`listing.s${step}Title`)
  const sub = t(`listing.s${step}Sub`)

  return (
    <form onSubmit={submit} className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-ink-3">{t('listing.step', { n: step })}</p>
        <div className="flex gap-1" aria-hidden>
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-ink' : 'bg-paper-3'}`}
            />
          ))}
        </div>
        <PageHeader title={title} description={sub} />
      </div>

      {step === 1 ? (
        <section className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sh-2 sm:p-6">
          <TextField
            label={t('listing.name')}
            value={draft.name}
            onChange={(e) => set('name', e.target.value)}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label={t('listing.type')}
              value={draft.parkingType}
              onChange={(e) => set('parkingType', e.target.value as ParkingType)}
            >
              {PARKING_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`lot.types.${type}`)}
                </option>
              ))}
            </SelectField>
            <TextField
              label={t('listing.capacity')}
              type="number"
              min={1}
              value={draft.totalCapacity}
              onChange={(e) => set('totalCapacity', Number(e.target.value))}
              required
            />
          </div>
          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <TextField
              label={t('listing.providerName')}
              value={draft.providerName}
              onChange={(e) => set('providerName', e.target.value)}
              required
            />
            <TextField
              label={t('listing.contactPhone')}
              type="tel"
              autoComplete="tel"
              value={draft.contactPhone}
              onChange={(e) => set('contactPhone', e.target.value)}
              required
            />
            <SelectField
              label={t('listing.providerType')}
              value={draft.providerType}
              onChange={(e) => set('providerType', e.target.value as ListingDraft['providerType'])}
            >
              <option value="Individual">{t('listing.individual')}</option>
              <option value="Business">{t('listing.business')}</option>
            </SelectField>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sh-2 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('listing.address')}
              value={draft.addressLine}
              onChange={(e) => set('addressLine', e.target.value)}
              required
            />
            <TextField
              label={t('listing.neighbourhood')}
              value={draft.neighbourhood}
              onChange={(e) => set('neighbourhood', e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{t('listing.pinHint')}</p>
            <div className="lot-map h-80 overflow-hidden rounded-card">
              <MapContainer center={CITY_CENTER} zoom={14} className="size-full">
                <MapTiles />
                <PickOnClick
                  onPick={(lat, lng) => {
                    setDraft((current) => ({ ...current, latitude: lat, longitude: lng }))
                    setPinError(false)
                  }}
                />
                {hasPin ? (
                  <Marker
                    position={[draft.latitude, draft.longitude]}
                    icon={pinIcon}
                    keyboard={false}
                  />
                ) : null}
              </MapContainer>
            </div>
            {pinError ? (
              <p role="alert" className="text-sm font-medium text-danger">
                {t('listing.pinMissing')}
              </p>
            ) : null}
          </div>
          <TextAreaField
            label={t('listing.arrival')}
            value={draft.arrivalInstructions}
            onChange={(e) => set('arrivalInstructions', e.target.value)}
          />
        </section>
      ) : null}

      {step === 3 ? (
        <section className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sh-2 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('listing.hourly')}
              type="number"
              min={0.1}
              step={0.1}
              value={draft.hourlyRate}
              onChange={(e) => set('hourlyRate', Number(e.target.value))}
              required
            />
            <TextField
              label={t('listing.dailyMax')}
              type="number"
              min={0}
              step={0.5}
              value={draft.dailyRate ?? ''}
              onChange={(e) =>
                set('dailyRate', e.target.value === '' ? null : Number(e.target.value))
              }
            />
            <TextField
              label={t('listing.opens')}
              type="time"
              value={draft.opensAt}
              onChange={(e) => set('opensAt', e.target.value)}
              required
            />
            <TextField
              label={t('listing.closes')}
              type="time"
              value={draft.closesAt}
              onChange={(e) => set('closesAt', e.target.value)}
              required
            />
          </div>
          <p className="text-sm text-ink-3">{t('listing.hoursHint')}</p>
        </section>
      ) : null}

      <ErrorNotice error={create.error} />

      <div className="flex flex-wrap justify-between gap-3">
        {step > 1 ? (
          <Button variant="secondary" onClick={() => setStep(step - 1)}>
            {t('listing.back')}
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" loading={create.isPending}>
          {step < 3
            ? t('listing.next')
            : create.isPending
              ? t('listing.saving')
              : t('listing.save')}
        </Button>
      </div>
    </form>
  )
}
