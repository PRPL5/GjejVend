import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, Loading, MoreButton, PageHeader } from '@/components/ui'
import { EmptyState, LoadError, StatusDot } from '@/components/Feedback'
import { SelectField, TextField } from '@/components/Field'
import { formatDate, formatMoney, lastFinishedWeek } from '@/lib/format'
import {
  useAdminPayouts,
  usePayoutBalances,
  useRecordPayout,
  useRunPayouts,
  type PayoutStatus,
} from './api'
import { outcomeTones, payoutTones } from './tones'

const statuses: PayoutStatus[] = ['Pending', 'Processing', 'Paid', 'Failed']

function RunPayoutsCard() {
  const { t } = useTranslation()
  const run = useRunPayouts()
  const [period, setPeriod] = useState(lastFinishedWeek)

  return (
    <Card title={t('admin.runPayouts')}>
      <p className="max-w-[60ch] text-ink-2">{t('admin.runHint')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('admin.from')}
          type="date"
          value={period.start}
          onChange={(event) => setPeriod({ ...period, start: event.target.value })}
        />
        <TextField
          label={t('admin.to')}
          type="date"
          value={period.end}
          onChange={(event) => setPeriod({ ...period, end: event.target.value })}
        />
      </div>
      <Button
        className="self-start"
        loading={run.isPending}
        onClick={() => run.mutate({ periodStart: period.start, periodEnd: period.end })}
      >
        {run.isPending ? t('admin.running') : t('admin.runPayouts')}
      </Button>

      {run.data ? (
        <ul className="rounded-card bg-surface px-5 shadow-sh-1 sm:px-6">
          {run.data.map((item) => (
            <li
              key={item.providerId}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-3 last:border-0"
            >
              <span className="min-w-0 flex-1 font-semibold">{item.providerName}</span>
              <StatusDot tone={outcomeTones[item.outcome ?? 'skipped'] ?? 'muted'}>
                {t(`admin.outcomes.${item.outcome ?? 'skipped'}`, {
                  defaultValue: item.outcome ?? '',
                })}
              </StatusDot>
              <span className="tabular w-24 text-right font-semibold">
                {formatMoney(item.amount, 'EUR')}
              </span>
              {item.detail ? (
                <span className="w-full text-sm text-ink-2">{item.detail}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  )
}

function BalancesCard() {
  const { t } = useTranslation()
  const balances = usePayoutBalances()
  const record = useRecordPayout()
  const [period, setPeriod] = useState(lastFinishedWeek)
  const [reference, setReference] = useState('')

  return (
    <Card title={t('admin.balances')}>
      <p className="max-w-[60ch] text-ink-2">{t('admin.recordHint')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('admin.from')}
          type="date"
          value={period.start}
          onChange={(event) => setPeriod({ ...period, start: event.target.value })}
        />
        <TextField
          label={t('admin.to')}
          type="date"
          value={period.end}
          onChange={(event) => setPeriod({ ...period, end: event.target.value })}
        />
      </div>
      <TextField
        label={t('admin.reference')}
        value={reference}
        onChange={(event) => setReference(event.target.value)}
      />
      <LoadError query={balances} />
      <ul>
        {balances.data?.items.map((row) => (
          <li
            key={row.providerId}
            className="flex items-center gap-4 border-b border-line py-3 last:border-0"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold">{row.providerName}</span>
              <span className="tabular text-ink-2">{formatMoney(row.balance, row.currency)}</span>
            </span>
            <Button
              variant="secondary"
              disabled={reference.trim() === '' || (row.balance ?? 0) <= 0}
              loading={record.isPending}
              onClick={() =>
                record.mutate({
                  providerId: row.providerId,
                  periodStart: period.start,
                  periodEnd: period.end,
                  reference,
                })
              }
            >
              {t('admin.markPaid')}
            </Button>
          </li>
        ))}
      </ul>
      <MoreButton list={balances} />
    </Card>
  )
}

export function AdminPayoutsPage() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<PayoutStatus | undefined>()
  const payouts = useAdminPayouts(status)

  return (
    <>
      <PageHeader title={t('admin.payoutsTitle')} />
      <div
        data-wide
        className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
      >
        <section className="flex flex-col gap-4">
          <div className="max-w-xs">
            <SelectField
              label={t('admin.filter')}
              value={status ?? ''}
              onChange={(event) =>
                setStatus((event.target.value || undefined) as PayoutStatus | undefined)
              }
            >
              <option value="">{t('admin.allStatuses')}</option>
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {t(`admin.payoutStatus.${value}`)}
                </option>
              ))}
            </SelectField>
          </div>

          {payouts.isPending ? <Loading /> : null}
          <LoadError query={payouts} />
          {payouts.data?.items.length === 0 ? (
            <EmptyState>{t('owner.noPayouts')}</EmptyState>
          ) : null}
          {payouts.data?.items.length ? (
            <ul className="rounded-card bg-surface px-5 shadow-sh-1 sm:px-6">
              {payouts.data.items.map((payout) => (
                <li
                  key={payout.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-4 last:border-0"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-semibold">{payout.providerName}</span>
                    <span className="text-sm text-ink-2">
                      {formatDate(payout.periodStart)} – {formatDate(payout.periodEnd)}
                    </span>
                  </span>
                  <StatusDot tone={payoutTones[payout.status ?? 'Pending'] ?? 'muted'}>
                    {t(`admin.payoutStatus.${payout.status ?? 'Pending'}`)}
                  </StatusDot>
                  <span className="tabular w-24 text-right font-semibold">
                    {formatMoney(payout.amount, payout.currency)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <MoreButton list={payouts} />
        </section>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 max-xl:order-first">
          <BalancesCard />
          <RunPayoutsCard />
        </div>
      </div>
    </>
  )
}
