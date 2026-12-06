import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextField } from '@/components/Field'
import { EmptyState, ErrorMessage, StatusDot } from '@/components/Feedback'
import { Button, Loading } from '@/components/ui'
import {
  useAddSpace,
  useDeleteSpace,
  useSpaces,
  useUpdateSpace,
  VEHICLE_TYPES,
  type Lot,
  type Space,
  type VehicleType,
} from '../lotsApi'
import { SaveError, Section } from './Section'

const emptySpace = {
  label: '',
  vehicleType: 'Car' as VehicleType,
  isCovered: false,
  isAccessible: false,
  hasEvCharger: false,
}

/** Named spots (A1, A2…). Only lots created in "spaces" mode have them; the others count capacity. */
export function SpacesSection({ lot }: { lot: Lot }) {
  const { t } = useTranslation('listings')
  const withSpaces = lot.inventoryMode === 'Spaces'
  const spaces = useSpaces(lot.id, withSpaces)
  const add = useAddSpace(lot.id)
  const update = useUpdateSpace(lot.id)
  const remove = useDeleteSpace(lot.id)
  const [form, setForm] = useState(emptySpace)

  if (!withSpaces) {
    return (
      <Section title={t('edit.sections.spaces')}>
        <p className="text-ink-2">{t('spaces.onlyCapacity')}</p>
      </Section>
    )
  }

  const toggle = (space: Space) =>
    update.mutate({
      ...space,
      id: space.id ?? '',
      status: space.status === 'Active' ? 'OutOfService' : 'Active',
    })

  return (
    <Section
      title={t('edit.sections.spaces')}
      save={add}
      saveLabel={t('spaces.add')}
      onSubmit={() =>
        add.mutate({ ...form, label: form.label.trim() }, { onSuccess: () => setForm(emptySpace) })
      }
    >
      {spaces.isPending ? <Loading /> : null}
      {spaces.isError ? (
        <ErrorMessage error={spaces.error} onRetry={() => void spaces.refetch()} />
      ) : null}
      {spaces.isSuccess && spaces.data.length === 0 ? (
        <EmptyState>{t('spaces.empty')}</EmptyState>
      ) : null}
      {spaces.isSuccess && spaces.data.length > 0 ? (
        <ul className="flex flex-col">
          {spaces.data.map((space) => (
            <li
              key={space.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-0"
            >
              <span className="flex flex-col gap-1">
                <span className="font-semibold">
                  {space.label} · {t(`features.vehicleTypes.${space.vehicleType ?? 'Car'}`)}
                </span>
                <StatusDot tone={space.status === 'Active' ? 'available' : 'muted'}>
                  {space.status === 'Active' ? t('spaces.active') : t('spaces.outOfService')}
                </StatusDot>
              </span>
              <span className="flex gap-2">
                <Button variant="secondary" className="min-h-11" onClick={() => toggle(space)}>
                  {t('spaces.toggle')}
                </Button>
                <Button
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => remove.mutate(space.id ?? '')}
                >
                  {t('spaces.delete')}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {update.error ? <SaveError error={update.error} /> : null}
      {remove.error ? <SaveError error={remove.error} /> : null}

      <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
        <TextField
          label={t('spaces.label')}
          value={form.label}
          maxLength={20}
          onChange={(e) => setForm({ ...form, label: e.target.value })}
          required
        />
        <SelectField
          label={t('spaces.vehicle')}
          value={form.vehicleType}
          onChange={(e) => setForm({ ...form, vehicleType: e.target.value as VehicleType })}
        >
          {VEHICLE_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`features.vehicleTypes.${type}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {(['isCovered', 'isAccessible', 'hasEvCharger'] as const).map((key) => (
          <label key={key} className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="size-5 accent-ink"
              checked={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
            />
            {t(
              `spaces.${key === 'isCovered' ? 'covered' : key === 'isAccessible' ? 'accessible' : 'ev'}`,
            )}
          </label>
        ))}
      </div>
    </Section>
  )
}
