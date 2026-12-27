import { Car, ScanLine } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Loading, Notice, PageHeader } from '@/components/ui'
import { Sheet } from '@/components/Sheet'
import { EmptyState, ErrorMessage, StatusDot } from '@/components/Feedback'
import { SelectField, TextAreaField, TextField } from '@/components/Field'
import {
  useArrivals,
  useCancelBooking,
  useDeskAction,
  type Arrival,
} from '@/features/booking/bookingsApi'
import { statusTones, useFormat } from '@/features/booking/format'
import { useNow } from '@/features/booking/useNow'
import { toDateInput } from '@/lib/format'

function dayRange(day: string): [string, string] {
  const start = new Date(`${day}T00:00:00`)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return [start.toISOString(), end.toISOString()]
}

const EARLY_CHECK_IN_MS = 3_600_000

const checkInIsOpen = (arrival: Arrival, now: number) =>
  now >= Date.parse(arrival.startsAt) - EARLY_CHECK_IN_MS

function CancelArrival({ arrival, onDone }: { arrival: Arrival; onDone: () => void }) {
  const { t } = useTranslation('bookings')
  const cancel = useCancelBooking(arrival.id)
  const [reason, setReason] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    cancel.mutate(reason, { onSuccess: onDone })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-ink-2">{t('arrivals.cancelNote', { plate: arrival.vehiclePlate })}</p>
      <TextAreaField
        label={t('arrivals.cancelReason')}
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
        required
      />
      {cancel.isError && <ErrorMessage error={cancel.error} />}
      <Button type="submit" variant="danger" loading={cancel.isPending}>
        {t('cancel.submit')}
      </Button>
      <Button variant="secondary" onClick={onDone}>
        {t('cancel.keep')}
      </Button>
    </form>
  )
}

export function ArrivalsPage() {
  const { t } = useTranslation('bookings')
  const format = useFormat()
  const now = useNow()
  const [day, setDay] = useState(() => toDateInput(new Date()))
  const [from, to] = dayRange(day)
  const [cancelling, setCancelling] = useState<Arrival | null>(null)
  const arrivals = useArrivals(from, to)
  const desk = useDeskAction()
  const [locationId, setLocationId] = useState('')
  const [token, setToken] = useState('')
  const [scanMode, setScanMode] = useState<'scan-in' | 'scan-out'>('scan-in')

  const locations = useMemo(
    () => [...new Map((arrivals.data ?? []).map((a) => [a.locationId, a.locationName])).entries()],
    [arrivals.data],
  )
  const selectedLocation = locationId || locations[0]?.[0] || ''

  function scan(event: FormEvent) {
    event.preventDefault()
    desk.mutate(
      { kind: scanMode, locationId: selectedLocation, token: token.trim() },
      { onSuccess: () => setToken('') },
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t('arrivals.title')} />
      <TextField
        label={t('arrivals.day')}
        type="date"
        className="sm:max-w-56"
        value={day}
        onChange={(e) => e.target.value && setDay(e.target.value)}
      />
      {arrivals.isPending && <Loading />}
      {arrivals.isError && (
        <ErrorMessage error={arrivals.error} onRetry={() => void arrivals.refetch()} />
      )}

      {desk.isError && <ErrorMessage error={desk.error} />}
      {desk.isSuccess && (
        <Notice tone="success">
          {t('arrivals.done', {
            plate: desk.data.vehiclePlate,
            status: t(`status.${desk.data.status}`),
          })}
        </Notice>
      )}

      {arrivals.data?.length === 0 && <EmptyState icon={Car}>{t('arrivals.empty')}</EmptyState>}
      {arrivals.data && arrivals.data.length > 0 && (
        <>
          <ul className="rounded-card bg-surface px-5 shadow-sh-1 sm:px-6">
            {arrivals.data.map((arrival) => (
              <li
                key={arrival.id}
                className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-4 last:border-0"
              >
                <div className="flex flex-col gap-1">
                  <span className="self-start tabular rounded-lg border border-field-edge bg-surface px-2.5 py-0.5 text-lg font-bold tracking-wide">
                    {arrival.vehiclePlate}
                  </span>
                  <span className="text-ink-2">
                    {format.period(arrival.startsAt, arrival.endsAt)} · {arrival.locationName}
                    {arrival.spaceLabel &&
                      ` · ${t('arrivals.space', { label: arrival.spaceLabel })}`}
                  </span>
                  <StatusDot tone={statusTones[arrival.status]}>
                    {t(`status.${arrival.status}`)}
                  </StatusDot>
                </div>
                {arrival.status === 'Confirmed' && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="ghost" onClick={() => setCancelling(arrival)}>
                      {t('arrivals.cancel')}
                    </Button>
                    {checkInIsOpen(arrival, now) && (
                      <Button
                        variant="secondary"
                        type="button"
                        loading={
                          desk.isPending &&
                          desk.variables?.kind === 'check-in' &&
                          desk.variables.bookingId === arrival.id
                        }
                        onClick={() => desk.mutate({ kind: 'check-in', bookingId: arrival.id })}
                      >
                        {t('arrivals.checkIn')}
                      </Button>
                    )}
                  </div>
                )}
                {arrival.status === 'Active' && (
                  <Button
                    variant="secondary"
                    type="button"
                    loading={
                      desk.isPending &&
                      desk.variables?.kind === 'check-out' &&
                      desk.variables.bookingId === arrival.id
                    }
                    onClick={() => desk.mutate({ kind: 'check-out', bookingId: arrival.id })}
                  >
                    {t('arrivals.checkOut')}
                  </Button>
                )}
              </li>
            ))}
          </ul>

          <form
            onSubmit={scan}
            className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sh-2 sm:p-6"
          >
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold tracking-[-0.02em]">
              <ScanLine aria-hidden className="size-5" />
              {t('arrivals.scanTitle')}
            </h2>
            <SelectField
              label={t('arrivals.location')}
              value={selectedLocation}
              onChange={(e) => setLocationId(e.target.value)}
            >
              {locations.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
            <TextField
              label={t('arrivals.token')}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              autoComplete="off"
              className="tabular uppercase"
              required
            />
            <div className="flex gap-2">
              <Button
                type="submit"
                variant="primary"
                onClick={() => setScanMode('scan-in')}
                loading={desk.isPending && scanMode === 'scan-in'}
              >
                {t('arrivals.scanCheckIn')}
              </Button>
              <Button
                variant="secondary"
                type="submit"
                onClick={() => setScanMode('scan-out')}
                loading={desk.isPending && scanMode === 'scan-out'}
              >
                {t('arrivals.scanCheckOut')}
              </Button>
            </div>
          </form>
        </>
      )}
      <Sheet
        open={cancelling !== null}
        title={t('cancel.title')}
        onClose={() => setCancelling(null)}
      >
        {cancelling && <CancelArrival arrival={cancelling} onDone={() => setCancelling(null)} />}
      </Sheet>
    </div>
  )
}
