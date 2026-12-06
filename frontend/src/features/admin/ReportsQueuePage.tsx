import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, ErrorNotice, Loading, PageShell } from '@/components/ui'
import { EmptyState, StatusDot } from '@/components/Feedback'
import { SelectField, TextAreaField } from '@/components/Field'
import { formatDate } from '@/lib/format'
import { AdminNav } from './AdminNav'
import { useReports, useResolveReport, type ReportAction, type ReportStatus } from './api'
import { reportTones } from './tones'

const statuses: ReportStatus[] = ['Open', 'Reviewing', 'Resolved', 'Dismissed']

interface ReportTargets {
  locationId?: string | null
  reviewId?: string | null
  reportedUserId?: string | null
}

/** Only offer actions that make sense for what was reported. */
export function actionsFor(report: ReportTargets): ReportAction[] {
  const actions: ReportAction[] = ['Dismiss', 'Resolve']
  if (report.reviewId) actions.push('HideReview')
  if (report.locationId) actions.push('SuspendLot')
  return actions
}

function targetKind(report: ReportTargets): 'lot' | 'review' | 'user' {
  return report.locationId ? 'lot' : report.reviewId ? 'review' : 'user'
}

function ResolveForm({ id, report }: { id: string; report: ReportTargets }) {
  const { t } = useTranslation()
  const resolve = useResolveReport()
  const options = actionsFor(report)
  const [action, setAction] = useState<ReportAction>(options[0] ?? 'Dismiss')
  const [resolution, setResolution] = useState('')

  return (
    <div className="flex flex-col gap-4 border-t border-line pt-4">
      <SelectField
        label={t('admin.reports.action')}
        value={action}
        onChange={(event) => setAction(event.target.value as ReportAction)}
      >
        {options.map((value) => (
          <option key={value} value={value}>
            {t(`admin.reports.actions.${value}`)}
          </option>
        ))}
      </SelectField>
      <TextAreaField
        label={t('admin.reports.resolution')}
        value={resolution}
        onChange={(event) => setResolution(event.target.value)}
      />
      <ErrorNotice error={resolve.error} />
      <Button
        className="self-start"
        loading={resolve.isPending}
        disabled={resolution.trim() === ''}
        onClick={() => resolve.mutate({ id, action, resolution })}
      >
        {t('admin.reports.submit')}
      </Button>
    </div>
  )
}

export function ReportsQueuePage() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<ReportStatus>('Open')
  const reports = useReports(status)

  return (
    <PageShell title={t('admin.reports.title')}>
      <AdminNav />
      <div className="max-w-xs">
        <SelectField
          label={t('admin.filter')}
          value={status}
          onChange={(event) => setStatus(event.target.value as ReportStatus)}
        >
          {statuses.map((value) => (
            <option key={value} value={value}>
              {t(`admin.reports.status.${value}`)}
            </option>
          ))}
        </SelectField>
      </div>

      {reports.isPending ? <Loading /> : null}
      <ErrorNotice error={reports.error} />
      {reports.data?.length === 0 ? <EmptyState>{t('admin.reports.empty')}</EmptyState> : null}

      <ul className="flex flex-col gap-3">
        {reports.data?.map((report) => (
          <li key={report.id}>
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="flex flex-col gap-1">
                  <p className="font-semibold">
                    {t(`report.categories.${report.category ?? 'Other'}`)} ·{' '}
                    {t(`admin.reports.target.${targetKind(report)}`)}
                  </p>
                  <p className="text-sm text-ink-2">{formatDate(report.createdAt)}</p>
                </div>
                <StatusDot tone={reportTones[report.status ?? 'Open'] ?? 'muted'}>
                  {t(`admin.reports.status.${report.status ?? 'Open'}`)}
                </StatusDot>
              </div>
              <p className="max-w-[66ch]">{report.description}</p>
              {report.resolution ? (
                <p className="text-sm text-ink-2">
                  {t('admin.reports.resolved')}: {report.resolution}
                </p>
              ) : null}
              {(report.status === 'Open' || report.status === 'Reviewing') && report.id ? (
                <ResolveForm id={report.id} report={report} />
              ) : null}
            </Card>
          </li>
        ))}
      </ul>
    </PageShell>
  )
}
