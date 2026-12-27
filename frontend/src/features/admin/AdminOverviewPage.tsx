import { ArrowRight, CircleCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { LoadError } from '@/components/Feedback'
import { Card, CardLink, Loading, PageHeader } from '@/components/ui'
import { useFormat } from '@/features/booking/format'
import { total } from '@/features/earnings/days'
import { EarningsCard } from '@/features/earnings/EarningsCard'
import { formatDate } from '@/lib/format'
import { useAdminPayouts, useCommissionDaily, useReports, useVerifications } from './api'

const SHOWN = 3
const PAYOUTS_SHOWN = 6

export function AdminOverviewPage() {
  const { t } = useTranslation()
  const format = useFormat()
  const daily = useCommissionDaily()

  return (
    <>
      <PageHeader title={t('admin.overview.title')} />
      <div
        data-wide
        className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
      >
        <div className="max-xl:order-2">
          <EarningsCard
            title={t('admin.platformCommission')}
            measure="commission"
            query={daily}
            facts={(days) => [
              { label: t('owner.gross'), value: format.money(total(days, 'gross'), 'EUR') },
              {
                label: t('admin.overview.toOwners'),
                value: format.money(total(days, 'net'), 'EUR'),
              },
              { label: t('earnings.paidBookings'), value: String(total(days, 'paidBookings')) },
            ]}
          />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 max-xl:contents">
          <ToDo />
          <div className="max-xl:order-3">
            <PendingPayouts />
          </div>
        </div>
      </div>
    </>
  )
}

type Task = { id: string; name: string; detail: string }

function TaskGroup({
  title,
  to,
  count,
  tasks,
}: {
  title: string
  to: string
  count: number
  tasks: Task[]
}) {
  if (count === 0) return null
  return (
    <section className="flex flex-col gap-1">
      <Link
        to={to}
        className="group flex min-h-11 items-center gap-3 font-bold text-ink no-underline"
      >
        <span className="tabular grid h-8 min-w-8 place-items-center rounded-full bg-lime px-2 font-extrabold text-lime-ink">
          {count}
        </span>
        {title}
        <ArrowRight
          aria-hidden
          className="ml-auto size-4 text-ink-3 transition-transform duration-(--duration-exit) group-hover:translate-x-0.5"
        />
      </Link>
      <ul className="flex flex-col">
        {tasks.slice(0, SHOWN).map((task) => (
          <li
            key={task.id}
            className="flex items-baseline justify-between gap-4 border-t border-line py-3"
          >
            <span className="min-w-0 truncate">{task.name}</span>
            <span className="shrink-0 text-sm text-ink-3">{task.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ToDo() {
  const { t } = useTranslation()
  const verifications = useVerifications('Pending')
  const reports = useReports('Open')
  const waiting = (verifications.data?.total ?? 0) + (reports.data?.total ?? 0)
  const loaded = verifications.data && reports.data

  return (
    <Card title={t('admin.overview.toDo')}>
      {verifications.isPending || reports.isPending ? <Loading /> : null}
      <LoadError query={verifications} />
      <LoadError query={reports} />
      {loaded && waiting === 0 ? (
        <p className="flex items-center gap-3 text-ink-2">
          <CircleCheck aria-hidden className="size-5 text-available" />
          {t('admin.overview.allDone')}
        </p>
      ) : null}
      <TaskGroup
        title={t('nav.adminVerifications')}
        to="/admin/verifications"
        count={verifications.data?.total ?? 0}
        tasks={(verifications.data?.items ?? []).map((item) => ({
          id: item.id ?? '',
          name: item.targetName ?? '',
          detail: formatDate(item.createdAt),
        }))}
      />
      <TaskGroup
        title={t('nav.adminReports')}
        to="/admin/reports"
        count={reports.data?.total ?? 0}
        tasks={(reports.data?.items ?? []).map((item) => ({
          id: item.id ?? '',
          name: item.description ?? '',
          detail: formatDate(item.createdAt),
        }))}
      />
    </Card>
  )
}

function PendingPayouts() {
  const { t } = useTranslation()
  const format = useFormat()
  const payouts = useAdminPayouts('Pending')

  return (
    <Card
      title={t('admin.overview.pendingPayouts')}
      action={<CardLink to="/admin/payouts">{t('admin.overview.openPayouts')}</CardLink>}
    >
      {payouts.isPending ? <Loading /> : null}
      <LoadError query={payouts} />
      {payouts.data?.items.length === 0 ? (
        <p className="text-ink-3">{t('admin.overview.noPending')}</p>
      ) : null}
      {payouts.data?.items.length ? (
        <ul className="-my-3 flex flex-col">
          {payouts.data.items.slice(0, PAYOUTS_SHOWN).map((payout) => (
            <li
              key={payout.id}
              className="flex items-center justify-between gap-4 border-b border-line py-3 last:border-0"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-semibold">{payout.providerName}</span>
                <span className="text-sm text-ink-3">
                  {formatDate(payout.periodStart)} – {formatDate(payout.periodEnd)}
                </span>
              </span>
              <span className="tabular font-bold">
                {format.money(payout.amount ?? 0, payout.currency ?? 'EUR')}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  )
}
