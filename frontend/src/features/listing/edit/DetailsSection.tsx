import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextAreaField, TextField } from '@/components/Field'
import { toLotRequest, useUpdateLot, type Lot } from '../lotsApi'
import { Section } from './Section'

/** Name, address, capacity, contact and the arrival/access texts. The pin and type stay as created. */
export function DetailsSection({ lot }: { lot: Lot }) {
  const { t } = useTranslation('listings')
  const update = useUpdateLot(lot.id)
  const [form, setForm] = useState({
    name: lot.name ?? '',
    addressLine: lot.addressLine ?? '',
    neighbourhood: lot.neighbourhood ?? '',
    totalCapacity: lot.totalCapacity ?? 1,
    contactPhone: lot.contactPhone ?? '',
    description: lot.description ?? '',
    arrivalInstructions: lot.arrivalInstructions ?? '',
    accessInstructions: lot.accessInstructions ?? '',
  })
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    update.reset()
    setForm((current) => ({ ...current, [key]: value }))
  }
  const orNull = (value: string) => (value.trim() === '' ? null : value.trim())

  return (
    <Section
      title={t('edit.sections.details')}
      save={update}
      onSubmit={() =>
        update.mutate(
          toLotRequest(lot, {
            name: form.name.trim(),
            addressLine: form.addressLine.trim(),
            neighbourhood: orNull(form.neighbourhood),
            totalCapacity: form.totalCapacity,
            contactPhone: orNull(form.contactPhone),
            description: orNull(form.description),
            arrivalInstructions: orNull(form.arrivalInstructions),
            accessInstructions: orNull(form.accessInstructions),
          }),
        )
      }
    >
      <TextField
        label={t('details.name')}
        value={form.name}
        onChange={(e) => set('name', e.target.value)}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('details.address')}
          value={form.addressLine}
          onChange={(e) => set('addressLine', e.target.value)}
          required
        />
        <TextField
          label={t('details.neighbourhood')}
          value={form.neighbourhood}
          onChange={(e) => set('neighbourhood', e.target.value)}
        />
        <TextField
          label={t('details.capacity')}
          type="number"
          inputMode="numeric"
          min={1}
          value={form.totalCapacity}
          onChange={(e) => set('totalCapacity', Number(e.target.value))}
          required
        />
        <TextField
          label={t('details.phone')}
          type="tel"
          autoComplete="tel"
          value={form.contactPhone}
          onChange={(e) => set('contactPhone', e.target.value)}
        />
      </div>
      <TextAreaField
        label={t('details.description')}
        value={form.description}
        onChange={(e) => set('description', e.target.value)}
      />
      <TextAreaField
        label={t('details.arrival')}
        value={form.arrivalInstructions}
        onChange={(e) => set('arrivalInstructions', e.target.value)}
      />
      <TextAreaField
        label={t('details.access')}
        value={form.accessInstructions}
        onChange={(e) => set('accessInstructions', e.target.value)}
      />
    </Section>
  )
}
