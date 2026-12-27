import { FileText } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, Loading, MoreButton, PageShell } from '@/components/ui'
import { EmptyState, LoadError, StatusDot } from '@/components/Feedback'
import { SelectField, TextAreaField } from '@/components/Field'
import { formatDate } from '@/lib/format'
import { AdminNav } from './AdminNav'
import {
  useOpenDocument,
  useReviewVerification,
  useVerifications,
  type VerificationStatus,
} from './api'
import { verificationTones } from './tones'

const statuses: VerificationStatus[] = ['Pending', 'Approved', 'Rejected']

function ReviewActions({ id, pending }: { id: string; pending: boolean }) {
  const { t } = useTranslation()
  const review = useReviewVerification()
  const [rejecting, setRejecting] = useState(false)
  const [notes, setNotes] = useState('')

  if (!pending) return null

  return (
    <div className="flex flex-col gap-4 border-t border-line pt-4">
      {rejecting ? (
        <>
          <TextAreaField
            label={t('admin.verification.notes')}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              disabled={notes.trim() === ''}
              onClick={() => review.mutate({ id, approve: false, notes })}
            >
              {t('admin.verification.confirmReject')}
            </Button>
            <Button variant="ghost" onClick={() => setRejecting(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => review.mutate({ id, approve: true })}>
            {t('admin.verification.approve')}
          </Button>
          <Button variant="ghost" onClick={() => setRejecting(true)}>
            {t('admin.verification.reject')}
          </Button>
        </div>
      )}
    </div>
  )
}

function Documents({ paths }: { paths: string[] }) {
  const { t } = useTranslation()
  const open = useOpenDocument()

  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-2 text-sm text-ink-2">
        <FileText aria-hidden className="size-4" />
        {t('admin.verification.documents', { count: paths.length })}
      </p>
      <div className="flex flex-wrap gap-2">
        {paths.map((path) => (
          <Button key={path} variant="ghost" onClick={() => open.mutate(path)}>
            {path.split('/').pop()}
          </Button>
        ))}
      </div>
    </div>
  )
}

export function VerificationQueuePage() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<VerificationStatus>('Pending')
  const queue = useVerifications(status)

  return (
    <PageShell title={t('admin.verification.title')}>
      <AdminNav />
      <div className="max-w-xs">
        <SelectField
          label={t('admin.filter')}
          value={status}
          onChange={(event) => setStatus(event.target.value as VerificationStatus)}
        >
          {statuses.map((value) => (
            <option key={value} value={value}>
              {t(`admin.verification.status.${value}`)}
            </option>
          ))}
        </SelectField>
      </div>

      {queue.isPending ? <Loading /> : null}
      <LoadError query={queue} />
      {queue.data?.items.length === 0 ? (
        <EmptyState>{t('admin.verification.empty')}</EmptyState>
      ) : null}

      <ul className="flex flex-col gap-3">
        {queue.data?.items.map((item) => (
          <li key={item.id}>
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="flex flex-col gap-1">
                  <p className="font-semibold">{item.targetName}</p>
                  <p className="text-sm text-ink-2">
                    {t(`admin.verification.target.${item.targetType ?? 'lot'}`)} ·{' '}
                    {formatDate(item.createdAt)}
                  </p>
                </div>
                <StatusDot tone={verificationTones[item.status ?? 'Pending'] ?? 'muted'}>
                  {t(`admin.verification.status.${item.status ?? 'Pending'}`)}
                </StatusDot>
              </div>
              <Documents paths={item.documentPaths ?? []} />
              {item.reviewNotes ? <p className="text-sm text-ink-2">“{item.reviewNotes}”</p> : null}
              {item.id ? <ReviewActions id={item.id} pending={item.status === 'Pending'} /> : null}
            </Card>
          </li>
        ))}
      </ul>
      <MoreButton list={queue} />
    </PageShell>
  )
}
