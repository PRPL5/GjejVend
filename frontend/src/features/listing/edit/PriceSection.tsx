import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '@/components/Field'
import { Loading } from '@/components/ui'
import { LoadError } from '@/components/Feedback'
import { useFormat } from '@/features/booking/format'
import { currentRate, useAddRate, useRates } from '../lotsApi'
import { Section } from './Section'

export function PriceSection({ locationId }: { locationId: string }) {
  const { t } = useTranslation('listings')
  const format = useFormat()
  const rates = useRates(locationId)
  const add = useAddRate(locationId)
  const [hourly, setHourly] = useState('')
  const [daily, setDaily] = useState('')
  const rate = rates.data ? currentRate(rates.data.items) : undefined
  const currency = rate?.currency ?? 'EUR'

  function submit() {
    add.mutate(
      { hourlyRate: Number(hourly), dailyRate: daily === '' ? null : Number(daily) },
      {
        onError: () => {
          setHourly(hourly)
          setDaily(daily)
        },
      },
    )
    setHourly('')
    setDaily('')
  }

  return (
    <Section title={t('edit.sections.price')} saveLabel={t('price.save')} onSubmit={submit}>
      {rates.isPending ? <Loading /> : null}
      <LoadError query={rates} />
      {rates.isSuccess ? (
        rate ? (
          <p className="flex flex-col gap-1">
            <span className="tabular font-display text-2xl font-extrabold tracking-[-0.02em]">
              {t('price.current', { hourly: format.money(rate.hourlyRate ?? 0, currency) })}
            </span>
            {rate.dailyRate != null ? (
              <span className="text-ink-2">
                {t('price.currentDaily', { daily: format.money(rate.dailyRate, currency) })}
              </span>
            ) : null}
          </p>
        ) : (
          <p className="text-ink-2">{t('price.none')}</p>
        )
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('price.hourly')}
          type="number"
          inputMode="decimal"
          min={0.1}
          step={0.1}
          value={hourly}
          onChange={(e) => setHourly(e.target.value)}
          required
        />
        <TextField
          label={t('price.daily')}
          type="number"
          inputMode="decimal"
          min={0}
          step={0.5}
          value={daily}
          onChange={(e) => setDaily(e.target.value)}
        />
      </div>
      <p className="text-sm text-ink-3">{t('price.hint')}</p>
    </Section>
  )
}
