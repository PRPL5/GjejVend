import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField, TextField } from '@/components/Field'
import { EmptyState, LoadError } from '@/components/Feedback'
import { Button, Loading, MoreButton } from '@/components/ui'
import { fromLocalInput, useFormat } from '@/features/booking/format'
import { isNew } from '@/lib/optimistic'
import {
  useAddOverride,
  useDeleteOverride,
  useOverrides,
  type Lot,
  type OverrideKind,
} from '../lotsApi'
import { Section } from './Section'

const KINDS: OverrideKind[] = ['Closed', 'ReducedCapacity', 'ExtraHours']

export function OverridesSection({ lot }: { lot: Lot }) {
  const { t } = useTranslation('listings')
  const format = useFormat()
  const overrides = useOverrides(lot.id)
  const add = useAddOverride(lot.id)
  const remove = useDeleteOverride(lot.id)
  const [form, setForm] = useState({
    kind: 'Closed' as OverrideKind,
    startsAt: '',
    endsAt: '',
    capacity: 0,
    reason: '',
  })
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  function submit() {
    add.mutate(
      {
        kind: form.kind,
        startsAt: fromLocalInput(form.startsAt),
        endsAt: fromLocalInput(form.endsAt),
        capacity: form.kind === 'ReducedCapacity' ? form.capacity : null,
        reason: form.reason.trim() || null,
      },
      { onError: () => setForm(form) },
    )
    setForm({ ...form, startsAt: '', endsAt: '', reason: '' })
  }

  return (
    <Section title={t('edit.sections.overrides')} saveLabel={t('overrides.add')} onSubmit={submit}>
      {overrides.isPending ? <Loading /> : null}
      <LoadError query={overrides} />
      {overrides.data?.items.length === 0 ? <EmptyState>{t('overrides.empty')}</EmptyState> : null}
      {overrides.data?.items.length ? (
        <ul className="flex flex-col">
          {overrides.data.items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-0"
            >
              <span className="flex flex-col">
                <span className="font-semibold">
                  {t(`overrides.kinds.${item.kind ?? 'Closed'}`)}
                  {item.kind === 'ReducedCapacity'
                    ? ` · ${t('overrides.spots', { count: item.capacity ?? 0 })}`
                    : ''}
                </span>
                <span className="text-sm text-ink-2">
                  {format.dateTime(item.startsAt ?? '')} – {format.dateTime(item.endsAt ?? '')}
                </span>
                {item.reason ? <span className="text-sm text-ink-3">{item.reason}</span> : null}
              </span>
              <Button
                variant="ghost"
                className="min-h-11"
                disabled={isNew(item.id)}
                onClick={() => remove.mutate(item.id ?? '')}
              >
                {t('overrides.delete')}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <MoreButton list={overrides} />

      <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
        <SelectField
          label={t('overrides.kind')}
          value={form.kind}
          onChange={(e) => set('kind', e.target.value as OverrideKind)}
        >
          {KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`overrides.kinds.${kind}`)}
            </option>
          ))}
        </SelectField>
        {form.kind === 'ReducedCapacity' ? (
          <TextField
            label={t('overrides.capacity')}
            type="number"
            inputMode="numeric"
            min={0}
            max={(lot.totalCapacity ?? 1) - 1}
            value={form.capacity}
            onChange={(e) => set('capacity', Number(e.target.value))}
            required
          />
        ) : (
          <span className="hidden sm:block" />
        )}
        <TextField
          label={t('overrides.starts')}
          type="datetime-local"
          value={form.startsAt}
          onChange={(e) => set('startsAt', e.target.value)}
          required
        />
        <TextField
          label={t('overrides.ends')}
          type="datetime-local"
          value={form.endsAt}
          onChange={(e) => set('endsAt', e.target.value)}
          required
        />
      </div>
      <TextField
        label={t('overrides.reason')}
        value={form.reason}
        onChange={(e) => set('reason', e.target.value)}
      />
    </Section>
  )
}
