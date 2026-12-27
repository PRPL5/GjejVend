import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LoadError, StatusDot } from '@/components/Feedback'
import { Button, Card, Loading, MoreButton } from '@/components/ui'
import { payoutTones } from '@/features/admin/tones'
import { useFormat } from '@/features/booking/format'
import { formatDate } from '@/lib/format'
import { useEarnings, useMyPayouts, useStartPayoutSetup } from './api'

const LAUNCH = '2026-01-01T00:00:00Z'

export function PayoutsCard() {
  const { t } = useTranslation()
  const format = useFormat()
  const [now] = useState(() => new Date().toISOString())
  const balance = useEarnings({ from: LAUNCH, to: now }).data?.balance
  const payouts = useMyPayouts()
  const setup = useStartPayoutSetup()

  function startSetup() {
    setup.mutate(undefined, {
      onSuccess: (link) => {
        if (link.url) window.location.assign(link.url)
      },
    })
  }

  return (
    <Card title={t('owner.payouts')}>
      {balance !== undefined ? (
        <p className="flex flex-col">
          <span className="font-display text-3xl font-extrabold tracking-[-0.03em]">
            {format.money(balance, 'EUR')}
          </span>
          <span className="text-sm text-ink-3">{t('owner.toBePaid')}</span>
        </p>
      ) : null}
      {payouts.isPending ? <Loading /> : null}
      <LoadError query={payouts} />
      {payouts.data?.items.length === 0 ? (
        <p className="text-ink-3">{t('owner.noPayouts')}</p>
      ) : null}
      {payouts.data?.items.length ? (
        <ul className="flex flex-col border-t border-line">
          {payouts.data.items.map((payout) => (
            <li
              key={payout.id}
              className="flex items-center justify-between gap-4 border-b border-line py-3 last:border-0"
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-sm">
                  {formatDate(payout.periodStart)} – {formatDate(payout.periodEnd)}
                </span>
                <StatusDot tone={payoutTones[payout.status ?? 'Pending'] ?? 'muted'}>
                  {t(`admin.payoutStatus.${payout.status ?? 'Pending'}`)}
                </StatusDot>
              </span>
              <span className="tabular font-bold">
                {format.money(payout.amount ?? 0, payout.currency ?? 'EUR')}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <MoreButton list={payouts} />
      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <p className="text-sm text-ink-3">{t('owner.setupHint')}</p>
        <Button variant="secondary" onClick={startSetup} loading={setup.isPending}>
          {t('owner.setupPayouts')}
        </Button>
      </div>
    </Card>
  )
}
