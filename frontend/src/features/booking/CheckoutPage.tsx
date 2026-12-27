import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { InvalidSummary, useInvalidFields } from '@/components/InvalidSummary'
import { ApiError } from '@/api/http'
import { Button, Loading, PageHeader } from '@/components/ui'
import { ErrorMessage, StatusDot } from '@/components/Feedback'
import { SelectField, TextField } from '@/components/Field'
import {
  useCheckoutPreview,
  useCreateBooking,
  type VehicleType,
} from '@/features/booking/bookingsApi'
import { FavoriteButton } from '@/features/booking/FavoriteButton'
import { fromLocalInput, readDateParam, toLocalInput, useFormat } from '@/features/booking/format'

const vehicleTypes: VehicleType[] = ['Car', 'Motorcycle', 'Van', 'Suv']

const waysOut: Record<string, 'nearby' | 'myBookings'> = {
  booking_no_capacity: 'nearby',
  booking_space_unavailable: 'nearby',
  booking_no_matching_space: 'nearby',
  booking_too_many_unpaid: 'myBookings',
  booking_duplicate_plate: 'myBookings',
}

function defaultStart(): Date {
  const start = new Date(Date.now() + 15 * 60_000)
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0)
  return start
}

function initialPeriod(params: URLSearchParams): [string, string] {
  const from = readDateParam(params, 'from')
  const to = readDateParam(params, 'to')
  const start = from ? new Date(from) : defaultStart()
  const end = to ? new Date(to) : new Date(start.getTime() + 2 * 3_600_000)
  return [toLocalInput(start), toLocalInput(end)]
}

export function CheckoutPage() {
  const { t } = useTranslation('bookings')
  const { locationId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const format = useFormat()
  const invalid = useInvalidFields()
  const [[startsAt, endsAt], setPeriod] = useState(() => initialPeriod(searchParams))
  const [plate, setPlate] = useState<string | null>(null)
  const [vehicleType, setVehicleType] = useState<VehicleType | null>(null)

  const validPeriod = startsAt !== '' && endsAt !== '' && new Date(endsAt) > new Date(startsAt)
  const preview = useCheckoutPreview(
    locationId,
    validPeriod ? fromLocalInput(startsAt) : '',
    validPeriod ? fromLocalInput(endsAt) : '',
    validPeriod,
  )
  const create = useCreateBooking()
  const defaultVehicle = preview.data?.defaultVehicle
  const plateValue = plate ?? defaultVehicle?.plate ?? ''
  const vehicleTypeValue = vehicleType ?? defaultVehicle?.vehicleType ?? 'Car'

  const wayOut = create.error instanceof ApiError && waysOut[create.error.code ?? '']

  const free = preview.data?.freeCapacity ?? 0
  const bookable = preview.isSuccess && preview.data.isOpen && free > 0

  function submit(event: FormEvent) {
    event.preventDefault()
    invalid.reset()
    if (!bookable) return
    create.mutate(
      {
        locationId,
        startsAt: fromLocalInput(startsAt),
        endsAt: fromLocalInput(endsAt),
        vehiclePlate: plateValue.trim(),
        vehicleType: vehicleTypeValue,
      },
      { onSuccess: (ticket) => navigate(`/bookings/${ticket.id}/pay`) },
    )
  }

  return (
    <form onSubmit={submit} {...invalid.formProps} className="flex flex-col gap-6 pb-28">
      <PageHeader
        title={preview.data?.locationName ?? t('checkout.title')}
        description={preview.data?.addressLine}
        actions={<FavoriteButton locationId={locationId} />}
      />

      <section className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('checkout.from')}
          type="datetime-local"
          value={startsAt}
          onChange={(e) => setPeriod([e.target.value, endsAt])}
          required
        />
        <TextField
          label={t('checkout.to')}
          type="datetime-local"
          value={endsAt}
          min={startsAt}
          onChange={(e) => setPeriod([startsAt, e.target.value])}
          aria-invalid={!validPeriod}
          required
        />
        {!validPeriod && (
          <p role="alert" className="text-sm font-medium text-danger sm:col-span-2">
            {t('checkout.invalidPeriod')}
          </p>
        )}
      </section>

      {preview.isLoading && <Loading />}
      {preview.isError && (
        <ErrorMessage error={preview.error} onRetry={() => void preview.refetch()} />
      )}
      {preview.isSuccess && (
        <p>
          {!preview.data.isOpen ? (
            <StatusDot tone="muted">{t('availability.closed')}</StatusDot>
          ) : free > 0 ? (
            <StatusDot tone="available">{t('availability.free', { count: free })}</StatusDot>
          ) : (
            <StatusDot tone="muted">{t('availability.full')}</StatusDot>
          )}
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('checkout.plate')}
          value={plateValue}
          onChange={(e) => setPlate(e.target.value.toUpperCase())}
          autoCapitalize="characters"
          autoComplete="off"
          pattern="[A-Za-z0-9][A-Za-z0-9 \-]{1,14}"
          className="tabular font-semibold"
          aria-describedby="plate-hint"
          required
        />
        <SelectField
          label={t('checkout.vehicleType')}
          value={vehicleTypeValue}
          onChange={(e) => setVehicleType(e.target.value as VehicleType)}
        >
          {vehicleTypes.map((type) => (
            <option key={type} value={type}>
              {t(`vehicleType.${type}`)}
            </option>
          ))}
        </SelectField>
      </section>

      <p id="plate-hint" className="-mt-3 text-sm text-ink-3">
        {t('checkout.plateHint')}
      </p>
      <InvalidSummary count={invalid.count} />

      <section className="flex flex-col gap-1">
        <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
          {t('checkout.payment')}
        </h2>
        <p className="text-ink-2">{t('checkout.paymentNote')}</p>
      </section>

      {create.isError && <ErrorMessage error={create.error} />}
      {wayOut ? (
        <Link
          to={wayOut === 'nearby' ? '/map' : '/bookings'}
          className="self-start font-semibold text-ink underline underline-offset-3"
        >
          {t(`checkout.${wayOut}`)}
        </Link>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <p className="flex flex-col">
            <span className="text-sm text-ink-2">{t('checkout.total')}</span>
            <span className="tabular font-display text-3xl font-extrabold tracking-[-0.03em]">
              {preview.isSuccess
                ? format.money(preview.data.totalAmount, preview.data.currency)
                : '–'}
            </span>
          </p>
          <Button
            type="submit"
            variant="primary"
            loading={create.isPending}
            disabled={!bookable}
            className="min-w-40"
          >
            {create.isPending ? t('checkout.submitting') : t('checkout.submit')}
          </Button>
        </div>
      </div>
    </form>
  )
}
