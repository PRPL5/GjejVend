import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { ApiError } from '@/api/http'
import { Button, ErrorNotice, Loading, Notice, PageShell, Stat } from '@/components/ui'
import { EmptyState, StatusDot } from '@/components/Feedback'
import { payoutTones } from '@/features/admin/tones'
import { FreeSpotControl } from '@/features/listing/FreeSpotControl'
import { formatDate, formatMoney } from '@/lib/format'
import { useEarnings, useMyPayouts, useStartPayoutSetup, type Range } from './api'

function startOfToday(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function EarningsSection({
  title,
  range,
  previous,
  lead = false,
}: {
  title: string
  range: Range
  previous: Range
  lead?: boolean
}) {
  const { t } = useTranslation()
  const earnings = useEarnings(range)
  const before = useEarnings(previous).data?.net ?? 0
  const change = before > 0 ? (((earnings.data?.net ?? 0) - before) / before) * 100 : null

  return (
    <section className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sh-2 sm:p-6">
      <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">{title}</h2>
      {earnings.isPending ? <Loading /> : null}
      <ErrorNotice error={earnings.error} />
      {earnings.data ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <p className="text-ink-2">{t('owner.net')}</p>
            <p
              className={`tabular font-display font-extrabold tracking-[-0.04em] ${lead ? 'text-5xl' : 'text-3xl'}`}
            >
              {formatMoney(earnings.data.net, earnings.data.currency)}
            </p>
            <p className="text-sm text-ink-2">
              {t('owner.bookings', { count: earnings.data.paidBookings ?? 0 })}
            </p>
            {change !== null ? (
              <p className="tabular text-sm text-ink-2">
                {t('owner.change', { change: `${change >= 0 ? '+' : ''}${change.toFixed(1)}%` })}
              </p>
            ) : null}
          </div>
          <dl className="grid grid-cols-2 gap-6 sm:grid-cols-3">
            <Stat
              label={t('owner.gross')}
              value={formatMoney(earnings.data.gross, earnings.data.currency)}
            />
            <Stat
              label={t('owner.commission')}
              value={formatMoney(earnings.data.commission, earnings.data.currency)}
            />
            <Stat
              label={t('owner.refunded')}
              value={formatMoney(earnings.data.refunded, earnings.data.currency)}
            />
          </dl>
        </div>
      ) : null}
    </section>
  )
}

export function OwnerDashboardPage() {
  const { t } = useTranslation()
  const [search] = useSearchParams()
  const [now] = useState(() => new Date())
  const today: Range = { from: startOfToday(now).toISOString(), to: now.toISOString() }
  const week: Range = {
    from: new Date(now.getTime() - 7 * 86_400_000).toISOString(),
    to: now.toISOString(),
  }

  const daysAgo = (date: string, days: number) =>
    new Date(Date.parse(date) - days * 86_400_000).toISOString()
  const yesterday: Range = { from: daysAgo(today.from, 1), to: daysAgo(today.to, 1) }
  const lastWeek: Range = { from: daysAgo(week.from, 7), to: week.from }

  const payouts = useMyPayouts()
  const setup = useStartPayoutSetup()
  const payoutsState = search.get('payouts')

  const notAProvider = payouts.error instanceof ApiError && payouts.error.status === 403

  function startSetup() {
    setup.mutate(undefined, {
      onSuccess: (link) => {
        if (link.url) window.location.assign(link.url)
      },
    })
  }

  if (notAProvider) {
    return (
      <PageShell title={t('owner.title')}>
        <Notice tone="warning">{t('owner.notProvider')}</Notice>
      </PageShell>
    )
  }

  return (
    <PageShell title={t('owner.title')}>
      {payoutsState === 'ready' ? <Notice tone="success">{t('owner.payoutsReady')}</Notice> : null}
      {payoutsState === 'refresh' ? (
        <Notice tone="warning">{t('owner.payoutsRefresh')}</Notice>
      ) : null}

      <FreeSpotControl />
      <EarningsSection title={t('owner.today')} range={today} previous={yesterday} lead />
      <EarningsSection title={t('owner.week')} range={week} previous={lastWeek} />

      <section className="flex flex-col gap-4 rounded-card bg-surface p-5 shadow-sh-2 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
              {t('owner.payouts')}
            </h2>
            <p className="max-w-[52ch] text-ink-2">{t('owner.setupHint')}</p>
          </div>
          <Button variant="secondary" onClick={startSetup} loading={setup.isPending}>
            {t('owner.setupPayouts')}
          </Button>
        </div>
        <ErrorNotice error={setup.error} />
        {payouts.isPending ? <Loading /> : null}
        {payouts.data?.length === 0 ? <EmptyState>{t('owner.noPayouts')}</EmptyState> : null}
        {payouts.data?.length ? (
          <ul>
            {payouts.data.map((payout) => (
              <li
                key={payout.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-4 last:border-0"
              >
                <span className="tabular min-w-0 flex-1">
                  {formatDate(payout.periodStart)} – {formatDate(payout.periodEnd)}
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
      </section>
    </PageShell>
  )
}
